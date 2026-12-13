/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  Camera,
  ImageOff,
  ListChecks,
  Trash2,
  UserRoundMinus,
  UserRoundPlus,
  Users,
} from 'lucide-react'

import { useAuth } from '@/features/auth/contexts/AuthContext'
import { getHamlets, getRts, getRws } from '@/features/kelola-wilayah/api'
import { WilayahCascadeFields } from '@/features/kelola-wilayah/components/WilayahCascadeFields'
import OfficialPositionTypeManager from '@/features/profil-desa-admin/components/OfficialPositionTypeManager'
import { TermEndBadge } from '@/features/profil-desa-admin/components/TermEndBadge'
import {
  demotePerangkatDesa,
  deleteOfficialPhoto,
  deletePerangkatDesa,
  findOfficialCandidate,
  getOfficialPositionTypes,
  getPerangkatDesa,
  promotePerangkatDesa,
  rotatePerangkatDesa,
  uploadOfficialPhoto,
} from '@/features/profil-desa-admin/api'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { PhotoCropDialog } from '@/components/ui/PhotoCropDialog'
import { RefreshButton } from '@/components/ui/RefreshButton'
import { SelectOptions } from '@/components/ui/SelectOptions'
import type { SelectChoice } from '@/components/ui/SelectOptions'
import { StatusPill } from '@/components/ui/StatusPill'
import { confirmDialog } from '@/shared/lib/dialog'
import { useConfirmDiscard } from '@/shared/hooks/useConfirmDiscard'
import { notifyError, notifySuccess, notifyWarning } from '@/shared/lib/toast'
import { getApiErrorMessage } from '@/shared/lib/apiError'
import type { ChangeEvent, FormEvent } from 'react'
import type {
  AccountPositionData,
  AreaScope,
  OfficialCandidate,
  OfficialPositionType,
} from '@/features/profil-desa-admin/types'
import type { Hamlet, Official, Rt, Rw } from '@/types'
import { todayDate as today } from '@/shared/lib/localDate'

// Nomor RW per id RW, untuk RT yang relasi RW-nya tidak dimuat.
type RwNumbers = Map<string, string>

type OfficialGroup = {
  key: string
  title: string
  hint?: string
  areaLabel?: string
  match: (official: Official) => boolean
  compare: (first: Official, second: Official, rwNumbers: RwNumbers) => number
}

type AccountPosition = { value: string; label: string; scope?: AreaScope }

type PositionOption = { value: string; label: string; scope?: AreaScope }

// Peringatan saat mengakhiri jabatan, mis. surat yang kehilangan pejabat berwenang.
type DemotionWarning = { code: string; position: string; count: number; message: string }

// Judul grup jabatan/wilayah yang sudah dijabat di form Tetapkan Pejabat.
const TAKEN_LABEL = 'Sudah dijabat (ganti lewat tombol Rotasi)'

// Tabel pejabat dipisah per tingkat. Jabatan yang bukan Kadus/RW/RT
// (Kades, Sekdes, Kasi, Kaur, staf, Staf SIDUTama) masuk tabel pertama,
// diurutkan sesuai DESA_ORDER lalu abjad.
const DESA_ORDER = ['kepala_desa', 'sekretaris_desa', 'kasi_pemerintahan', 'kaur_tu_umum']

const areaNumber = (value: unknown) => Number(value) || 0

const OFFICIAL_GROUPS: OfficialGroup[] = [
  {
    key: 'desa',
    title: 'Perangkat Desa',
    hint: 'Kepala Desa, Sekretaris Desa, Kasi, Kaur, dan staf',
    match: (official) => !['kadus', 'rw', 'rt'].includes(official.position),
    compare: (first, second) => {
      const rank = (official: Official) => {
        const index = DESA_ORDER.indexOf(official.position)
        return index === -1 ? DESA_ORDER.length : index
      }

      return (
        rank(first) - rank(second) ||
        String(positionLabel(first)).localeCompare(String(positionLabel(second)))
      )
    },
  },
  {
    key: 'kadus',
    title: 'Kepala Dusun',
    areaLabel: 'Dusun',
    match: (official) => official.position === 'kadus',
    compare: (first, second) =>
      String(first.hamlet?.name ?? '').localeCompare(String(second.hamlet?.name ?? '')),
  },
  {
    key: 'rw',
    title: 'Ketua RW',
    areaLabel: 'RW',
    match: (official) => official.position === 'rw',
    compare: (first, second) => areaNumber(first.rw?.number) - areaNumber(second.rw?.number),
  },
  {
    key: 'rt',
    title: 'Ketua RT',
    areaLabel: 'RT / RW',
    match: (official) => official.position === 'rt',
    compare: (first, second, rwNumbers) => {
      const rwOf = (official: Official) =>
        areaNumber(official.rw?.number ?? rwNumbers.get(String(official.rt?.rw_id)))

      return (
        rwOf(first) - rwOf(second) || areaNumber(first.rt?.number) - areaNumber(second.rt?.number)
      )
    },
  },
]

// Jabatan yang punya akun login dan peran di aplikasi (OfficialPosition di
// backend), beserta labelnya, dari GET /official-position-types
// (`account_positions`). Label tidak ditulis di FE supaya sama dengan tabel
// pejabat; label Staf SIDUTama mengikuti SID_APP_NAME di backend.
const toAccountPositions = (response: {
  data?: { account_positions?: AccountPositionData[] }
}): AccountPosition[] =>
  (response?.data?.account_positions ?? []).map((position) => ({
    value: position.code,
    label: position.label,
    scope: position.scope ?? undefined,
  }))

const findAccountPosition = (accountPositions: AccountPosition[], value: string | undefined) =>
  accountPositions.find((position) => position.value === value)

const positionLabel = (official: Official) => official.position_label ?? official.position

// Calon dikirim sebagai akun untuk jabatan berakun, sebagai data warga
// untuk jabatan tanpa akun.
const candidateTarget = (
  accountPositions: AccountPosition[],
  position: string,
  candidate: OfficialCandidate,
) =>
  findAccountPosition(accountPositions, position)
    ? { user_id: candidate.user_id }
    : { citizen_id: candidate.citizen_id }

const PHOTO_TYPES = 'image/png,image/jpeg,image/webp'

// Dashboard warga, tujuan Staf SIDUTama setelah menyerahkan jabatannya.
const WARGA_HOME = '/surat-saya'

type PromotionForm = {
  candidate: OfficialCandidate | null
  photo: File | null
  position: string
  rt_id: string
  rw_id: string
  hamlet_id: string
  started_at: string
  term_ends_at: string
  phone_wa: string
  notes: string
}

type RotationForm = {
  official: Official
  candidate: OfficialCandidate | null
  photo: File | null
  started_at: string
  term_ends_at: string
  notes: string
}

type DemotionForm = { official: Official; notes: string }

/**
 * Syarat Tetapkan/Rotasi yang belum terpenuhi, atau null bila siap. Tombol
 * tetap aktif supaya klik yang terlalu cepat dijawab dengan peringatan,
 * bukan tombol mati tanpa penjelasan.
 */
function missingAssignmentStep(
  candidate: OfficialCandidate | null,
  photo: File | null,
): string | null {
  if (!candidate) return 'Cek NIK calon pejabat dulu: isi NIK lalu klik Cari.'
  if (!candidate.eligible) {
    return `${candidate.name} tidak dapat ditetapkan: ${candidate.reason ?? 'tidak memenuhi syarat'}`
  }
  if (!photo) return 'Unggah foto pejabat lebih dulu.'

  return null
}

const EMPTY_PROMOTION: PromotionForm = {
  candidate: null,
  photo: null,
  position: '',
  rt_id: '',
  rw_id: '',
  hamlet_id: '',
  started_at: today(),
  term_ends_at: '',
  phone_wa: '',
  notes: '',
}

function unwrap<T>(response: { data?: { data?: T[] } }): T[] {
  return response?.data?.data ?? []
}

function formatDate(value: string | null | undefined) {
  return value ? new Date(value).toLocaleDateString('id-ID') : '-'
}

function describeArea(official: Official, rwNumbers: RwNumbers) {
  if (official.position === 'rt') {
    const rwNumber = official.rw?.number ?? rwNumbers?.get(String(official.rt?.rw_id))

    return `RT ${official.rt?.number ?? '-'} / RW ${rwNumber ?? '-'}`
  }

  if (official.position === 'rw') return `RW ${official.rw?.number ?? '-'}`
  if (official.position === 'kadus') return `Dusun ${official.hamlet?.name ?? '-'}`

  return 'Desa'
}

function OfficialPhoto({ src, name }: { src: string | null; name?: string | null }) {
  return (
    <div className="sid-profil-desa-avatar sid-profil-desa-avatar-tiny">
      {src ? (
        <img src={src} alt={`Foto ${name ?? 'pejabat'}`} className="h-full w-full object-cover" />
      ) : (
        <Users size={18} className="sid-profil-desa-avatar-placeholder" />
      )}
    </div>
  )
}

/**
 * Foto pejabat wajib diunggah saat penetapan dan rotasi; pratinjaunya
 * tampil begitu berkas dipilih.
 */
type PhotoFieldProps = {
  file: File | null
  onChange: (file: File | null) => void
  disabled: boolean
}

function PhotoField({ file, onChange, disabled }: PhotoFieldProps) {
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  const input = useRef<HTMLInputElement>(null)
  // Berkas pilihan yang sedang dipotong persegi sebelum dipakai.
  const [picked, setPicked] = useState<File | null>(null)

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )

  return (
    <div className="sid-form-group">
      <label className="sid-form-label" htmlFor="official-photo">
        Foto pejabat *
      </label>
      <div className="flex items-center gap-3">
        <OfficialPhoto src={preview} name="pejabat baru" />
        {/* Bukan `required`: validasi bawaan browser akan mendahului
            peringatan cek NIK. Kelengkapannya dicek missingAssignmentStep. */}
        <input
          id="official-photo"
          aria-required="true"
          type="file"
          accept={PHOTO_TYPES}
          disabled={disabled}
          ref={input}
          onChange={(event) => setPicked(event.target.files?.[0] ?? null)}
        />
      </div>
      <small className="sid-admin-cell-meta">
        PNG, JPG, atau WEBP. Maksimal 5 MB. Foto dipotong persegi sebelum disimpan.
      </small>

      {picked && (
        <PhotoCropDialog
          source={picked}
          title="Atur Foto Pejabat"
          onCancel={() => {
            // Batal memotong: kosongkan pilihan supaya form tidak terkirim tanpa foto.
            setPicked(null)
            if (input.current) input.current.value = ''
            onChange(null)
          }}
          onConfirm={(photo) => {
            setPicked(null)
            onChange(photo)
          }}
        />
      )}
    </div>
  )
}

/**
 * Memilih calon pejabat lewat NIK. Backend mencari warga ber-NIK itu di
 * desa ini beserta akunnya, dan memberi tahu bila ia tidak dapat ditetapkan
 * pada jabatan yang dipilih.
 */
type CandidatePickerProps = {
  candidate: OfficialCandidate | null
  position: string
  onChange: (candidate: OfficialCandidate | null) => void
  disabled: boolean
}

function CandidatePicker({ candidate, position, onChange, disabled }: CandidatePickerProps) {
  const [nik, setNik] = useState('')
  const [searching, setSearching] = useState(false)
  const [lookupError, setLookupError] = useState('')

  const handleLookup = async () => {
    setSearching(true)
    setLookupError('')
    onChange(null)

    try {
      const response = await findOfficialCandidate(nik, position)

      onChange(response?.data?.data ?? null)
    } catch (requestError) {
      setLookupError(getApiErrorMessage(requestError, 'Gagal mencari NIK.'))
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="sid-form-group">
      <label className="sid-form-label" htmlFor="candidate-nik">
        NIK warga *
      </label>
      <div className="flex gap-2">
        <input
          id="candidate-nik"
          type="text"
          inputMode="numeric"
          maxLength={16}
          placeholder="16 digit NIK"
          value={nik}
          disabled={disabled}
          onChange={(event) => {
            setNik(event.target.value.replace(/\D/g, ''))
            onChange(null)
          }}
        />
        <button
          type="button"
          className="sid-button sid-button-outline"
          disabled={disabled || searching || !position || nik.length !== 16}
          onClick={handleLookup}
        >
          {searching ? 'Mencari...' : 'Cari'}
        </button>
      </div>

      {lookupError && (
        <p className="sid-admin-alert sid-admin-alert-error" role="alert">
          {lookupError}
        </p>
      )}
      {candidate && (
        <p
          className={candidate.eligible ? 'sid-info' : 'sid-admin-alert sid-admin-alert-error'}
          role="status"
        >
          {candidate.name}
          {candidate.username ? ` (@${candidate.username})` : ''}
          {candidate.eligible ? ' dapat ditetapkan.' : ` - ${candidate.reason}`}
        </p>
      )}
    </div>
  )
}

/**
 * Penetapan, rotasi, dan pengakhiran jabatan pejabat desa. Untuk jabatan
 * yang punya akun, menetapkan jabatan mengubah peran akun warga menjadi
 * peran jabatan itu dan mengakhirinya mengembalikan peran warga; jabatan
 * tanpa akun hanya dicatat pada data warga. Rotasi melakukan keduanya
 * sekaligus untuk jabatan dan wilayah yang sama.
 */
export default function PejabatDesaPage() {
  const { user } = useAuth()
  const [officials, setOfficials] = useState<Official[]>([])
  const [positionTypes, setPositionTypes] = useState<OfficialPositionType[]>([])
  const [accountPositions, setAccountPositions] = useState<AccountPosition[]>([])
  const [managingTypes, setManagingTypes] = useState(false)
  const [areas, setAreas] = useState<{ rts: Rt[]; rws: Rw[]; hamlets: Hamlet[] }>({
    rts: [],
    rws: [],
    hamlets: [],
  })
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState('')
  const [warnings, setWarnings] = useState<DemotionWarning[]>([])
  const [statusFilter, setStatusFilter] = useState('aktif')
  const [promotion, setPromotion] = useState<PromotionForm | null>(null)
  const [rotation, setRotation] = useState<RotationForm | null>(null)
  const [demotion, setDemotion] = useState<DemotionForm | null>(null)
  // Satu input berkas tersembunyi dipakai bersama oleh tombol "Ganti foto"
  // tiap baris; pejabat yang dituju disimpan di ref.
  const photoInput = useRef<HTMLInputElement>(null)
  // Berkas dari galeri yang sedang dipotong persegi sebelum diunggah.
  const [cropping, setCropping] = useState<{ file: File; official: Official } | null>(null)
  const photoTarget = useRef<Official | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)

    try {
      const [officialResponse, typeResponse, rtResponse, rwResponse, hamletResponse] =
        await Promise.all([
          getPerangkatDesa(),
          getOfficialPositionTypes(),
          getRts(),
          getRws(),
          getHamlets(),
        ])

      setOfficials(unwrap(officialResponse))
      setPositionTypes(unwrap(typeResponse))
      setAccountPositions(toAccountPositions(typeResponse))
      setAreas({
        rts: unwrap(rtResponse),
        rws: unwrap(rwResponse),
        hamlets: unwrap(hamletResponse),
      })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Gagal memuat data pejabat.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const rwNumbers = useMemo(
    (): RwNumbers => new Map(areas.rws.map((rw) => [String(rw.id), rw.number])),
    [areas.rws],
  )

  // Jabatan dan wilayah yang sedang dijabat, beserta nama pejabatnya.
  // Backend menolak pejabat kedua (409), jadi pilihannya dikumpulkan di grup
  // "Sudah dijabat" yang nonaktif dan diwarnai; penggantinya lewat rotasi.
  const occupied = useMemo(() => {
    const holders = new Map<string, string>()
    officials
      .filter((official) => official.is_active)
      .forEach((official) => {
        const areaId = official.rt_id ?? official.rw_id ?? official.hamlet_id
        holders.set(
          areaId ? `${official.position}:${areaId}` : official.position,
          official.citizen?.name ?? '',
        )
      })
    return holders
  }, [officials])

  // Pilihan jabatan: jabatan berakun, lalu jenis jabatan aktif tanpa akun.
  // Jabatan berwilayah (RT/RW/Kadus) dicek per wilayah di pilihan wilayahnya.
  const positionOptions = useMemo(() => {
    const withHolder = (option: PositionOption, single: boolean): SelectChoice => ({
      value: option.value,
      label: option.label,
      takenNote: single ? occupied.get(option.value) : undefined,
    })

    return [
      ...accountPositions.map((position) => withHolder(position, !position.scope)),
      ...positionTypes
        .filter((type) => type.is_active)
        .map((type) =>
          withHolder(
            { value: type.code, label: `${type.label} (tanpa akun)` },
            type.is_single_occupant,
          ),
        ),
    ]
  }, [accountPositions, positionTypes, occupied])

  // Wilayah yang sudah punya pejabat untuk jabatan yang sedang ditetapkan.
  const areaHolder = (areaId: number) => occupied.get(`${promotion?.position}:${areaId}`)

  const officialGroups = useMemo(() => {
    const filtered = officials.filter((official) =>
      statusFilter === 'semua' ? true : official.is_active === (statusFilter === 'aktif'),
    )

    return OFFICIAL_GROUPS.map((group) => ({
      ...group,
      officials: filtered
        .filter(group.match)
        .sort(
          (first, second) =>
            Number(second.is_active) - Number(first.is_active) ||
            group.compare(first, second, rwNumbers),
        ),
    }))
  }, [officials, statusFilter, rwNumbers])

  // afterSuccess: langkah setelah berhasil; bawaannya memuat ulang daftar.
  const run = async (
    request: () => Promise<{ data?: { message?: string; warnings?: DemotionWarning[] } }>,
    successMessage: string,
    afterSuccess: () => unknown = loadData,
  ) => {
    setProcessing(true)
    setError('')
    setWarnings([])

    try {
      const response = await request()

      notifySuccess(response?.data?.message ?? successMessage)
      setWarnings(response?.data?.warnings ?? [])
      setPromotion(null)
      setRotation(null)
      setDemotion(null)
      await afterSuccess()
    } catch (requestError) {
      const message = getApiErrorMessage(requestError, 'Aksi pejabat gagal diproses.')
      // Pesan juga tetap di dalam modal; toast memastikan terlihat walau
      // modal yang panjang sedang tergulir ke tombol di bawah.
      setError(message)
      notifyError(message)
    } finally {
      setProcessing(false)
    }
  }

  const handlePromote = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!promotion) return undefined
    // Calon (lolos cek NIK) dan foto wajib.
    const missing = missingAssignmentStep(promotion.candidate, promotion.photo)
    if (missing || !promotion.candidate || !promotion.photo) {
      notifyWarning(missing ?? 'Lengkapi data pejabat lebih dulu.')
      return undefined
    }
    const { candidate, photo } = promotion

    const scope = findAccountPosition(accountPositions, promotion.position)?.scope

    return run(
      () =>
        promotePerangkatDesa({
          ...candidateTarget(accountPositions, promotion.position, candidate),
          position: promotion.position,
          ...(scope ? { [scope]: Number(promotion[scope]) } : {}),
          started_at: promotion.started_at,
          term_ends_at: promotion.term_ends_at,
          phone_wa: promotion.phone_wa,
          notes: promotion.notes,
          photo,
        }),
      'Pejabat berhasil ditetapkan.',
    )
  }

  const handleRotate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!rotation) return undefined
    const missing = missingAssignmentStep(rotation.candidate, rotation.photo)
    if (missing || !rotation.candidate || !rotation.photo) {
      notifyWarning(missing ?? 'Lengkapi data pejabat lebih dulu.')
      return undefined
    }
    const { candidate, photo } = rotation

    // Staf SIDUTama yang menyerahkan jabatannya sendiri langsung menjadi
    // warga: buka dashboard warga dengan memuat ulang halaman, supaya data
    // akun (peran warga) dibaca ulang dari server tanpa menunggu logout.
    // Memuat ulang lewat AuthContext di sini akan memicu ProtectedRoute
    // halaman staf lebih dulu, jadi tidak dipakai.
    const handsOverOwnPosition = rotation.official.user_id === user?.id
    const afterSuccess = handsOverOwnPosition ? () => window.location.assign(WARGA_HOME) : loadData

    return run(
      () =>
        rotatePerangkatDesa(rotation.official.id, {
          ...candidateTarget(accountPositions, rotation.official.position, candidate),
          started_at: rotation.started_at,
          term_ends_at: rotation.term_ends_at,
          notes: rotation.notes,
          photo,
        }),
      'Rotasi pejabat berhasil diproses.',
      afterSuccess,
    )
  }

  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    const official = photoTarget.current

    event.target.value = ''
    if (!file || !official) return undefined

    setCropping({ file, official })
  }

  const uploadCropped = (photo: File) => {
    if (!cropping) return undefined

    const { official } = cropping

    setCropping(null)
    return run(() => uploadOfficialPhoto(official.id, photo), 'Foto pejabat berhasil diperbarui.')
  }

  const handleDeletePhoto = async (official: Official) => {
    if (
      !(await confirmDialog({
        title: `Hapus foto ${official.citizen?.name ?? 'pejabat'}?`,
        message: 'Tindakan ini tidak dapat dibatalkan.',
        confirmLabel: 'Hapus',
      }))
    )
      return undefined

    return run(() => deleteOfficialPhoto(official.id), 'Foto pejabat berhasil dihapus.')
  }

  const pickPhotoFor = (official: Official) => {
    photoTarget.current = official
    photoInput.current?.click()
  }

  const handleDemote = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!demotion) return undefined

    return run(
      () =>
        demotePerangkatDesa(demotion.official.id, demotion.notes ? { notes: demotion.notes } : {}),
      'Jabatan berhasil diakhiri.',
    )
  }

  const handleDelete = async (official: Official) => {
    if (
      !(await confirmDialog({
        title: `Hapus riwayat jabatan ${official.citizen?.name ?? ''}?`,
        message: 'Tindakan ini tidak dapat dibatalkan.',
        confirmLabel: 'Hapus',
      }))
    )
      return undefined

    return run(() => deletePerangkatDesa(official.id), 'Riwayat jabatan berhasil dihapus.')
  }

  const promotionScope = findAccountPosition(accountPositions, promotion?.position)?.scope

  // Selama modal terbuka, error aksi tampil di dalam modal; di halaman ia
  // tertutup overlay. Pesan lama dibersihkan saat modal dibuka.
  const modalOpen = Boolean(promotion || rotation || demotion)
  // Peringatan "Buang perubahan?" untuk modal Tetapkan, Rotasi, dan Akhiri
  // Jabatan: isian dianggap berubah bila ada kolom yang sudah diisi.
  const closePromotion = () => setPromotion(null)
  const closeRotation = () => setRotation(null)
  const closeDemotion = () => setDemotion(null)
  const promotionDirty = Boolean(
    promotion &&
    (promotion.candidate ||
      promotion.photo ||
      promotion.position ||
      promotion.term_ends_at ||
      promotion.phone_wa ||
      promotion.notes),
  )
  const rotationDirty = Boolean(
    rotation && (rotation.candidate || rotation.photo || rotation.term_ends_at || rotation.notes),
  )
  const demotionDirty = Boolean(demotion?.notes)
  const openCloser = promotion
    ? closePromotion
    : rotation
      ? closeRotation
      : demotion
        ? closeDemotion
        : null
  const requestClose = useConfirmDiscard(promotionDirty || rotationDirty || demotionDirty, {
    disabled: processing,
    escapeClose: openCloser,
  })

  const openModal = (open: () => void) => {
    setError('')
    open()
  }
  const errorAlert = error && (
    <p className="sid-admin-alert sid-admin-alert-error" role="alert">
      {error}
    </p>
  )

  return (
    <div className="sid-operator-page">
      <div className="sid-operator-content">
        <div className="sid-operator-header">
          <div>
            <h1>Pejabat Desa</h1>
            <p>Kelola pejabat desa yang memiliki akun beserta masa jabatannya.</p>
          </div>
          <div className="sid-admin-page-actions">
            <RefreshButton onRefresh={loadData} disabled={processing} />
            <button
              type="button"
              className="sid-button sid-button-outline"
              disabled={processing}
              onClick={() => setManagingTypes(true)}
            >
              <ListChecks size={16} />
              Kelola Jenis Jabatan
            </button>
            <button
              type="button"
              className="sid-operator-primary"
              disabled={processing}
              onClick={() =>
                openModal(() => setPromotion({ ...EMPTY_PROMOTION, started_at: today() }))
              }
            >
              <UserRoundPlus size={16} />
              Tetapkan Pejabat
            </button>
          </div>
        </div>

        <p className="sid-admin-alert" role="note">
          Menetapkan jabatan yang punya akun mengubah peran akun warga menjadi peran jabatan
          tersebut, dan mengakhirinya mengembalikan akun itu menjadi warga. Jabatan tanpa akun hanya
          dicatat pada data warga. Rotasi mengganti pejabat pada jabatan dan wilayah yang sama dalam
          satu langkah. Calon pejabat dipilih lewat NIK-nya dan fotonya wajib diunggah.
        </p>

        <input
          ref={photoInput}
          type="file"
          accept={PHOTO_TYPES}
          hidden
          aria-label="Unggah foto pejabat"
          onChange={handlePhotoChange}
        />

        {cropping && (
          <PhotoCropDialog
            source={cropping.file}
            title={`Atur Foto ${cropping.official.citizen?.name ?? 'Pejabat'}`}
            confirmLabel="Simpan foto"
            onCancel={() => setCropping(null)}
            onConfirm={(photo) => void uploadCropped(photo)}
          />
        )}

        {!modalOpen && errorAlert}
        {warnings.map((warning) => (
          <p key={warning.code ?? warning.message} className="sid-warning-box" role="alert">
            {warning.message}
          </p>
        ))}

        <div className="sid-operator-filter-card">
          <div className="sid-operator-filter-field">
            <p>Status</p>
            <select
              aria-label="Saring status jabatan"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="aktif">Sedang menjabat</option>
              <option value="riwayat">Riwayat (sudah berakhir)</option>
              <option value="semua">Semua</option>
            </select>
          </div>
        </div>

        {officialGroups.map((group) => (
          <section
            key={group.key}
            className="sid-pejabat-group"
            aria-labelledby={`pejabat-${group.key}`}
          >
            <h2 id={`pejabat-${group.key}`} className="sid-org-section-title">
              {group.title} <span>({loading ? '…' : group.officials.length})</span>
            </h2>
            {group.hint && <p className="sid-org-subtitle sid-pejabat-group-hint">{group.hint}</p>}

            <div className="sid-operator-table-card">
              <div className="sid-operator-table-wrapper">
                <table className="sid-operator-table">
                  <thead>
                    <tr>
                      <th>Nama</th>
                      <th>{group.areaLabel ?? 'Jabatan'}</th>
                      <th className="center">Mulai</th>
                      <th className="center">Akhir Masa Jabatan</th>
                      <th className="center">Status</th>
                      <th className="center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="empty">
                          Memuat data pejabat...
                        </td>
                      </tr>
                    ) : group.officials.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="empty">
                          Tidak ada data {group.title}.
                        </td>
                      </tr>
                    ) : (
                      group.officials.map((official) => (
                        <tr key={official.id}>
                          <td className="primary-text">
                            <div className="flex items-center gap-3">
                              <OfficialPhoto
                                src={official.photo_img}
                                name={official.citizen?.name}
                              />
                              <div>
                                {official.citizen?.name ?? '-'}
                                {!official.user_id && (
                                  <small className="sid-admin-cell-meta">Tanpa akun login</small>
                                )}
                                {official.is_active && !official.photo_img && (
                                  <small className="sid-admin-cell-meta">Belum ada foto</small>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className={group.areaLabel === 'Dusun' ? undefined : 'center'}>
                            {group.areaLabel
                              ? describeArea(official, rwNumbers)
                              : positionLabel(official)}
                          </td>
                          <td className="center">{formatDate(official.started_at)}</td>
                          <td className="center">
                            {official.is_active ? (
                              <div className="flex flex-col items-center gap-1">
                                {formatDate(official.term_ends_at)}
                                <TermEndBadge termEndsAt={official.term_ends_at} />
                              </div>
                            ) : (
                              `Berakhir ${formatDate(official.ended_at)}`
                            )}
                          </td>
                          <td className="center">
                            <StatusPill active={official.is_active}>
                              {official.is_active ? 'Menjabat' : 'Berakhir'}
                            </StatusPill>
                          </td>
                          <td className="center">
                            <div className="sid-operator-actions">
                              {official.is_active && (
                                <>
                                  <button
                                    type="button"
                                    className="sid-operator-action detail"
                                    title={official.photo_img ? 'Ganti foto' : 'Unggah foto'}
                                    aria-label={`Ganti foto ${official.citizen?.name ?? 'pejabat'}`}
                                    disabled={processing}
                                    onClick={() => pickPhotoFor(official)}
                                  >
                                    <Camera size={16} />
                                  </button>
                                  {official.photo_img && (
                                    <button
                                      type="button"
                                      className="sid-operator-action delete"
                                      title="Hapus foto"
                                      aria-label={`Hapus foto ${official.citizen?.name ?? 'pejabat'}`}
                                      disabled={processing}
                                      onClick={() => handleDeletePhoto(official)}
                                    >
                                      <ImageOff size={16} />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="sid-operator-action edit"
                                    title="Rotasi: ganti dengan pejabat baru"
                                    aria-label={`Rotasi ${official.citizen?.name ?? 'pejabat'}`}
                                    disabled={processing}
                                    onClick={() =>
                                      openModal(() =>
                                        setRotation({
                                          official,
                                          candidate: null,
                                          photo: null,
                                          started_at: today(),
                                          term_ends_at: '',
                                          notes: '',
                                        }),
                                      )
                                    }
                                  >
                                    <ArrowLeftRight size={16} />
                                  </button>
                                  {/* Staf SIDUTama hanya satu dan tidak boleh kosong:
                                      penggantinya lewat rotasi. */}
                                  {official.position !== 'staf_sid' && (
                                    <button
                                      type="button"
                                      className="sid-operator-action toggle"
                                      title="Akhiri jabatan"
                                      aria-label={`Akhiri jabatan ${official.citizen?.name ?? 'pejabat'}`}
                                      disabled={processing}
                                      onClick={() =>
                                        openModal(() => setDemotion({ official, notes: '' }))
                                      }
                                    >
                                      <UserRoundMinus size={16} />
                                    </button>
                                  )}
                                </>
                              )}
                              {!official.is_active && (
                                <button
                                  type="button"
                                  className="sid-operator-action delete"
                                  title="Hapus riwayat jabatan"
                                  aria-label={`Hapus riwayat ${official.citizen?.name ?? 'pejabat'}`}
                                  disabled={processing}
                                  onClick={() => handleDelete(official)}
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        ))}
      </div>

      {promotion && (
        <div className="sid-modal-overlay">
          <form className="sid-modal" onSubmit={handlePromote}>
            <h2>Tetapkan Pejabat</h2>
            {errorAlert}

            <label className="sid-form-group">
              <span className="sid-form-label">Jabatan *</span>
              <select
                required
                value={promotion.position}
                onChange={(event) =>
                  // Kelayakan calon bergantung pada jabatan, jadi calon
                  // dicari ulang setiap jabatan berganti.
                  setPromotion({
                    ...promotion,
                    candidate: null,
                    position: event.target.value,
                    rt_id: '',
                    rw_id: '',
                    hamlet_id: '',
                  })
                }
              >
                <option value="">Pilih jabatan</option>
                <SelectOptions choices={positionOptions} takenLabel={TAKEN_LABEL} />
              </select>
              <span className="sid-form-help">
                Jabatan yang sudah dijabat ada di bagian bawah daftar beserta nama pejabatnya, dan
                diganti lewat tombol Rotasi.
              </span>
            </label>

            <CandidatePicker
              candidate={promotion.candidate}
              position={promotion.position}
              disabled={processing}
              onChange={(candidate) =>
                setPromotion((current) => current && { ...current, candidate })
              }
            />

            <PhotoField
              file={promotion.photo}
              disabled={processing}
              onChange={(photo) => setPromotion((current) => current && { ...current, photo })}
            />

            {(promotionScope === 'rt_id' || promotionScope === 'rw_id') && (
              <WilayahCascadeFields
                depth={promotionScope === 'rt_id' ? 'rt' : 'rw'}
                idPrefix="promosi-wilayah"
                required
                value={{
                  hamletId: promotion.hamlet_id,
                  rwId: promotion.rw_id,
                  rtId: promotion.rt_id,
                }}
                onChange={(area) =>
                  setPromotion({
                    ...promotion,
                    hamlet_id: area.hamletId,
                    rw_id: area.rwId,
                    rt_id: area.rtId,
                  })
                }
                // Hanya tingkat jabatan yang dicek; dusun/RW di atasnya penyaring.
                takenNote={(level, areaId) =>
                  level === (promotionScope === 'rt_id' ? 'rt' : 'rw')
                    ? areaHolder(areaId)
                    : undefined
                }
                takenLabel={TAKEN_LABEL}
                renderField={({ id, label, control }) => (
                  <label key={id} className="sid-form-group" htmlFor={id}>
                    <span className="sid-form-label">{label} *</span>
                    {control}
                  </label>
                )}
              />
            )}

            {promotionScope === 'hamlet_id' && (
              <label className="sid-form-group">
                <span className="sid-form-label">Dusun *</span>
                <select
                  required
                  value={promotion.hamlet_id}
                  onChange={(event) =>
                    setPromotion({ ...promotion, hamlet_id: event.target.value })
                  }
                >
                  <option value="">Pilih dusun</option>
                  <SelectOptions
                    takenLabel={TAKEN_LABEL}
                    choices={areas.hamlets.map((hamlet) => ({
                      value: String(hamlet.id),
                      label: hamlet.name,
                      takenNote: areaHolder(hamlet.id),
                    }))}
                  />
                </select>
              </label>
            )}

            <label className="sid-form-group">
              <span className="sid-form-label">Mulai menjabat *</span>
              <input
                required
                type="date"
                value={promotion.started_at}
                onChange={(event) => setPromotion({ ...promotion, started_at: event.target.value })}
              />
            </label>

            <label className="sid-form-group">
              <span className="sid-form-label">Akhir masa jabatan</span>
              <input
                type="date"
                min={promotion.started_at}
                value={promotion.term_ends_at}
                onChange={(event) =>
                  setPromotion({ ...promotion, term_ends_at: event.target.value })
                }
              />
            </label>

            <label className="sid-form-group">
              <span className="sid-form-label">Nomor WhatsApp</span>
              <input
                type="text"
                maxLength={20}
                value={promotion.phone_wa}
                onChange={(event) => setPromotion({ ...promotion, phone_wa: event.target.value })}
              />
            </label>

            <label className="sid-form-group">
              <span className="sid-form-label">Catatan</span>
              <textarea
                rows={2}
                value={promotion.notes}
                onChange={(event) => setPromotion({ ...promotion, notes: event.target.value })}
              />
            </label>

            <div className="sid-modal-actions">
              <button
                type="button"
                className="sid-button sid-button-outline"
                onClick={() => requestClose(closePromotion)}
              >
                Batal
              </button>
              <button type="submit" className="sid-button sid-button-primary" disabled={processing}>
                {processing ? 'Memproses...' : 'Tetapkan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {rotation && (
        <div className="sid-modal-overlay">
          <form className="sid-modal" onSubmit={handleRotate}>
            <h2>Rotasi {positionLabel(rotation.official)}</h2>
            {errorAlert}
            <p>
              {rotation.official.citizen?.name ?? 'Pejabat saat ini'} (
              {describeArea(rotation.official, rwNumbers)}) diakhiri jabatannya dan digantikan warga
              ber-NIK berikut, pada jabatan dan wilayah yang sama.
            </p>
            {rotation.official.user_id === user?.id && (
              <p className="sid-warning-box" role="note">
                Anda menyerahkan jabatan Anda sendiri. Setelah rotasi, akun Anda kembali menjadi
                warga dan Anda langsung dialihkan ke dashboard warga.
              </p>
            )}

            <CandidatePicker
              candidate={rotation.candidate}
              position={rotation.official.position}
              disabled={processing}
              onChange={(candidate) =>
                setRotation((current) => current && { ...current, candidate })
              }
            />

            <PhotoField
              file={rotation.photo}
              disabled={processing}
              onChange={(photo) => setRotation((current) => current && { ...current, photo })}
            />

            <label className="sid-form-group">
              <span className="sid-form-label">Mulai menjabat *</span>
              <input
                required
                type="date"
                value={rotation.started_at}
                onChange={(event) => setRotation({ ...rotation, started_at: event.target.value })}
              />
            </label>

            <label className="sid-form-group">
              <span className="sid-form-label">Akhir masa jabatan</span>
              <input
                type="date"
                min={rotation.started_at}
                value={rotation.term_ends_at}
                onChange={(event) => setRotation({ ...rotation, term_ends_at: event.target.value })}
              />
            </label>

            <label className="sid-form-group">
              <span className="sid-form-label">Catatan</span>
              <textarea
                rows={2}
                value={rotation.notes}
                onChange={(event) => setRotation({ ...rotation, notes: event.target.value })}
              />
            </label>

            <div className="sid-modal-actions">
              <button
                type="button"
                className="sid-button sid-button-outline"
                onClick={() => requestClose(closeRotation)}
              >
                Batal
              </button>
              <button type="submit" className="sid-button sid-button-primary" disabled={processing}>
                {processing ? 'Memproses...' : 'Rotasi'}
              </button>
            </div>
          </form>
        </div>
      )}

      {demotion && (
        <div className="sid-modal-overlay">
          <form className="sid-modal" onSubmit={handleDemote}>
            <h2>Akhiri Jabatan</h2>
            {errorAlert}
            <p>
              {demotion.official.citizen?.name ?? 'Pejabat'} berhenti sebagai{' '}
              {positionLabel(demotion.official)} ({describeArea(demotion.official, rwNumbers)})
              {demotion.official.user_id ? ' dan akunnya kembali menjadi warga' : ''}. Jabatan ini
              kosong sampai pejabat baru ditetapkan.
            </p>

            <label className="sid-form-group">
              <span className="sid-form-label">Catatan</span>
              <textarea
                rows={2}
                value={demotion.notes}
                onChange={(event) => setDemotion({ ...demotion, notes: event.target.value })}
              />
            </label>

            <div className="sid-modal-actions">
              <button
                type="button"
                className="sid-button sid-button-outline"
                onClick={() => requestClose(closeDemotion)}
              >
                Batal
              </button>
              <button type="submit" className="sid-button sid-button-primary" disabled={processing}>
                {processing ? 'Memproses...' : 'Akhiri Jabatan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {managingTypes && (
        <OfficialPositionTypeManager
          types={positionTypes}
          onChanged={loadData}
          onClose={() => setManagingTypes(false)}
        />
      )}

      <SiteFooter />
    </div>
  )
}
