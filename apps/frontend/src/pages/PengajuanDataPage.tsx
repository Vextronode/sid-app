// ==========================================
// PengajuanDataPage.tsx
// Pengajuan data penduduk oleh warga yang belum terdata di desa (mis. tidak
// ikut impor data): per orang atau satu KK, dengan foto KK, foto KTP, dan
// foto wajah. Diperiksa petugas desa; setelah disetujui warga mendaftar
// akun sendiri. Status dipantau dengan token klaim di perangkat ini.
// ==========================================

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react'

import { AuthLogo } from '@/features/auth/components/AuthLogo'
import { AuthCopyright } from '@/features/auth/components/AuthCopyright'
import { CameraCapture } from '@/features/auth/components/CameraCapture'
import { useAuthBackground } from '@/features/auth/hooks/useAuthBackground'
import {
  requiresKtp,
  useCitizenDataSubmission,
} from '@/features/pengajuan-data/hooks/useCitizenDataSubmission'
import type { MemberForm } from '@/features/pengajuan-data/hooks/useCitizenDataSubmission'
import type { Option, SubmissionOptions } from '@/features/pengajuan-data/api'
import { HAL_DAFTAR, HAL_LOGIN } from '@/lib/constants/routes'

type State = ReturnType<typeof useCitizenDataSubmission>

function formatDate(value: string | null) {
  if (!value) return '-'

  return new Date(value).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })
}

export default function PengajuanDataPage() {
  const background = useAuthBackground()
  const state = useCitizenDataSubmission()

  return (
    <div className={background.className} style={background.style}>
      <div className="sid-login-card sid-login-card--wide">
        <AuthLogo />

        <div className="sid-login-header">
          <h1 className="sid-login-title">Pengajuan Data Penduduk</h1>
          <p className="sid-login-description">
            Untuk warga yang datanya belum ada di data desa. Ajukan data Anda (atau satu KK) di sini
            tanpa perlu datang ke kantor desa. Setelah disetujui petugas, daftarkan akun Anda.
          </p>
        </div>

        {state.token ? <StatusView state={state} /> : <SubmissionForm state={state} />}

        <div className="sid-login-footer">
          <p className="sid-login-register-text">
            Data Anda sudah terdaftar?
            <Link to={HAL_DAFTAR} className="sid-login-register-button">
              Daftar akun
            </Link>
          </p>
          <Link to={HAL_LOGIN} className="sid-login-back">
            <ArrowLeft size={14} aria-hidden="true" /> Kembali ke Login
          </Link>
          <AuthCopyright />
        </div>
      </div>
    </div>
  )
}

function StatusView({ state }: { state: State }) {
  const { status, statusLoading, statusError, token } = state

  if (!status) {
    return statusError ? (
      <div className="sid-data-submission-status">
        <div className="sid-login-error">{statusError}</div>
        <button
          type="button"
          className="sid-login-submit"
          onClick={() => void state.refreshStatus()}
          disabled={statusLoading}
        >
          <span>{statusLoading ? 'Memeriksa...' : 'Coba Lagi'}</span>
          <RotateCcw size={16} />
        </button>
      </div>
    ) : (
      <p className="sid-login-description">Memuat status pengajuan...</p>
    )
  }

  const Icon =
    status.status === 'approved' ? CheckCircle2 : status.status === 'rejected' ? XCircle : Clock
  const title = {
    pending: 'Pengajuan sedang diperiksa',
    approved: 'Pengajuan disetujui',
    rejected: 'Pengajuan ditolak',
  }[status.status]

  return (
    <div className="sid-data-submission-status" role="status">
      <div className={`sid-data-submission-status-head is-${status.status}`}>
        <Icon size={20} aria-hidden="true" />
        <strong>{title}</strong>
      </div>

      <dl className="sid-data-submission-status-list">
        <dt>Jenis</dt>
        <dd>{status.scope === 'family' ? 'Satu KK' : 'Perorangan'}</dd>
        <dt>Anggota</dt>
        <dd>{status.members.join(', ')}</dd>
        <dt>Diajukan</dt>
        <dd>{formatDate(status.submitted_at)}</dd>
        {status.decided_at && (
          <>
            <dt>Diputuskan</dt>
            <dd>{formatDate(status.decided_at)}</dd>
          </>
        )}
      </dl>

      {status.status === 'pending' && (
        <p className="sid-login-description">
          Petugas desa sedang memeriksa data dan foto Anda. Buka halaman ini lagi dari perangkat
          yang sama untuk melihat hasilnya.
        </p>
      )}
      {status.status === 'approved' && (
        <p className="sid-login-description">
          Data Anda sudah masuk ke data desa. Sekarang Anda bisa{' '}
          <Link to={HAL_DAFTAR} className="sid-login-register-button">
            mendaftar akun
          </Link>{' '}
          dengan NIK Anda.
        </p>
      )}
      {status.status === 'rejected' && status.notes && (
        <div className="sid-login-error">Catatan petugas: {status.notes}</div>
      )}

      {statusError && <div className="sid-login-error">{statusError}</div>}

      <details className="sid-data-submission-token">
        <summary>Kode pengajuan</summary>
        <p>Simpan kode ini bila ingin memeriksa status dari perangkat lain.</p>
        <code>{token}</code>
      </details>

      <div className="sid-data-submission-actions">
        {status.status === 'pending' ? (
          <button
            type="button"
            className="sid-login-submit"
            onClick={() => void state.refreshStatus()}
            disabled={statusLoading}
          >
            <span>{statusLoading ? 'Memeriksa...' : 'Perbarui Status'}</span>
            <RotateCcw size={16} />
          </button>
        ) : (
          <button type="button" className="sid-login-submit" onClick={state.startOver}>
            <span>Buat Pengajuan Baru</span>
            <Plus size={16} />
          </button>
        )}
      </div>
    </div>
  )
}

function SubmissionForm({ state }: { state: State }) {
  const { options, family, members, errors } = state

  if (state.optionsError) return <div className="sid-login-error">{state.optionsError}</div>
  if (!options) return <p className="sid-login-description">Memuat formulir...</p>

  return (
    <form
      className="sid-login-form sid-data-submission-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void state.submit()
      }}
    >
      {errors.general && <div className="sid-login-error">{errors.general}</div>}

      <fieldset className="sid-data-submission-section">
        <legend>Jenis Pengajuan</legend>
        <div className="sid-data-submission-choice">
          {[
            ['person', 'Perorangan', 'Saya sendiri (masuk ke KK yang sudah ada atau KK baru).'],
            ['family', 'Satu KK', 'Seluruh anggota keluarga dalam satu Kartu Keluarga.'],
          ].map(([value, label, hint]) => (
            <label key={value} className={family.scope === value ? 'is-selected' : ''}>
              <input
                type="radio"
                name="scope"
                value={value}
                checked={family.scope === value}
                onChange={() => state.updateFamily('scope', value)}
              />
              <span>
                <strong>{label}</strong>
                <small>{hint}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="sid-data-submission-section">
        <legend>Data Kartu Keluarga</legend>
        <div className="sid-data-submission-grid">
          <Field label="No. Kartu Keluarga" error={errors.no_kk}>
            <input
              className="sid-login-input"
              inputMode="numeric"
              maxLength={16}
              value={family.no_kk}
              onChange={(event) => state.updateFamily('no_kk', event.target.value)}
              placeholder="16 digit No KK"
            />
          </Field>
          <Field label="RT / RW / Dusun" error={errors.rt_id}>
            <select
              className="sid-login-input"
              value={family.rt_id}
              onChange={(event) => state.updateFamily('rt_id', event.target.value)}
            >
              <option value="">Pilih wilayah</option>
              {options.rts.map((rt) => (
                <option key={rt.id} value={rt.id}>
                  RT {rt.rt}
                  {rt.rw ? ` / RW ${rt.rw}` : ''}
                  {rt.hamlet ? ` - ${rt.hamlet}` : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Alamat" error={errors.family_address} wide>
            <input
              className="sid-login-input"
              value={family.family_address}
              onChange={(event) => state.updateFamily('family_address', event.target.value)}
              placeholder="Nama jalan/kampung, nomor rumah"
            />
          </Field>
          <Field label="Status Kependudukan" error={errors.residency_type}>
            <select
              className="sid-login-input"
              value={family.residency_type}
              onChange={(event) => state.updateFamily('residency_type', event.target.value)}
            >
              <option value="lokal">Penduduk lokal</option>
              <option value="pendatang">Pendatang</option>
            </select>
          </Field>
          {family.residency_type === 'pendatang' && (
            <Field label="Daerah Asal" error={errors.origin_region}>
              <input
                className="sid-login-input"
                value={family.origin_region}
                onChange={(event) => state.updateFamily('origin_region', event.target.value)}
                placeholder="Kota/kabupaten asal"
              />
            </Field>
          )}
          <Field label="Nomor HP" error={errors.phone}>
            <input
              className="sid-login-input"
              inputMode="tel"
              value={family.phone}
              onChange={(event) => state.updateFamily('phone', event.target.value)}
              placeholder="08xxxxxxxxxx"
            />
          </Field>
          <Field label="Foto Kartu Keluarga" error={errors.kk_photo} wide>
            <FileInput file={state.kkPhoto} onChange={state.setKkPhoto} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="sid-data-submission-section">
        <legend>{family.scope === 'family' ? 'Anggota Keluarga' : 'Data Diri'}</legend>
        {errors.members && <div className="sid-login-error">{errors.members}</div>}

        {members.map((member, index) => (
          <MemberFields
            key={member.key}
            index={index}
            member={member}
            options={options}
            state={state}
            showHeader={family.scope === 'family'}
          />
        ))}

        {family.scope === 'family' && members.length < options.max_members && (
          <button type="button" className="sid-data-submission-add" onClick={state.addMember}>
            <Plus size={14} aria-hidden="true" /> Tambah anggota
          </button>
        )}
      </fieldset>

      <fieldset className="sid-data-submission-section">
        <legend>Foto Wajah Pengaju</legend>
        <p className="sid-data-submission-hint">
          Foto wajah {members[state.applicantIndex]?.name || 'pengaju'} untuk dicocokkan petugas
          dengan foto KTP.
        </p>
        <CameraCapture photo={state.facePhoto} onChange={state.setFacePhoto} />
        {errors.face_photo && <span className="sid-login-field-error">{errors.face_photo}</span>}
      </fieldset>

      <button type="submit" className="sid-login-submit" disabled={state.submitting}>
        <span>{state.submitting ? 'Mengirim...' : 'Kirim Pengajuan'}</span>
        <Send size={16} />
      </button>
    </form>
  )
}

function MemberFields({
  index,
  member,
  options,
  state,
  showHeader,
}: {
  index: number
  member: MemberForm
  options: SubmissionOptions
  state: State
  showHeader: boolean
}) {
  const error = (field: string) => state.errors[`members.${index}.${field}`]
  const set = (field: keyof MemberForm) => (value: string) =>
    state.updateMember(index, field, value)
  const needsKtp = requiresKtp(member)

  return (
    <div className="sid-data-submission-member">
      {showHeader && (
        <div className="sid-data-submission-member-head">
          <strong>Anggota {index + 1}</strong>
          <label className="sid-data-submission-applicant">
            <input
              type="radio"
              name="applicant"
              checked={state.applicantIndex === index}
              onChange={() => state.setApplicantIndex(index)}
            />
            Ini saya (pengaju)
          </label>
          {state.members.length > 1 && (
            <button
              type="button"
              className="sid-data-submission-remove"
              onClick={() => state.removeMember(index)}
              aria-label={`Hapus anggota ${index + 1}`}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div className="sid-data-submission-grid">
        <Field label="NIK" error={error('nik')}>
          <input
            className="sid-login-input"
            inputMode="numeric"
            maxLength={16}
            value={member.nik}
            onChange={(event) => set('nik')(event.target.value)}
            placeholder="16 digit NIK"
          />
        </Field>
        <Field label="Nama Lengkap" error={error('name')}>
          <input
            className="sid-login-input"
            value={member.name}
            onChange={(event) => set('name')(event.target.value)}
          />
        </Field>
        <Field label="Tempat Lahir" error={error('place_of_birth')}>
          <input
            className="sid-login-input"
            value={member.place_of_birth}
            onChange={(event) => set('place_of_birth')(event.target.value)}
          />
        </Field>
        <Field label="Tanggal Lahir" error={error('date_of_birth')}>
          <input
            type="date"
            className="sid-login-input"
            value={member.date_of_birth}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(event) => set('date_of_birth')(event.target.value)}
          />
        </Field>
        <SelectField
          label="Jenis Kelamin"
          value={member.gender}
          onChange={set('gender')}
          error={error('gender')}
          options={[
            { value: 'L', label: 'Laki-laki' },
            { value: 'P', label: 'Perempuan' },
          ]}
        />
        <SelectField
          label="Hubungan dalam Keluarga"
          value={member.family_role}
          onChange={set('family_role')}
          error={error('family_role')}
          options={options.family_roles}
        />
        <SelectField
          label="Agama"
          value={member.religion}
          onChange={set('religion')}
          error={error('religion')}
          options={options.religions}
        />
        <SelectField
          label="Status Perkawinan"
          value={member.marital_status}
          onChange={set('marital_status')}
          error={error('marital_status')}
          options={options.marital_statuses}
        />
        <SelectField
          label="Pendidikan Terakhir"
          value={member.last_education}
          onChange={set('last_education')}
          error={error('last_education')}
          options={options.last_educations}
        />
        <SelectField
          label="Pekerjaan"
          value={member.occupation_id}
          onChange={set('occupation_id')}
          error={error('occupation_id')}
          options={options.occupations.map((occupation) => ({
            value: String(occupation.id),
            label: occupation.name,
          }))}
        />
        <Field label="Nama Ayah" error={error('father_name_text')}>
          <input
            className="sid-login-input"
            value={member.father_name_text}
            onChange={(event) => set('father_name_text')(event.target.value)}
          />
        </Field>
        <Field label="Nama Ibu" error={error('mother_name_text')}>
          <input
            className="sid-login-input"
            value={member.mother_name_text}
            onChange={(event) => set('mother_name_text')(event.target.value)}
          />
        </Field>
        <Field
          label={needsKtp ? 'Foto KTP' : 'Foto KTP (opsional untuk anak)'}
          error={error('ktp_photo')}
          wide
        >
          <FileInput
            file={member.ktp_photo}
            onChange={(file) => state.updateMember(index, 'ktp_photo', file)}
          />
        </Field>
      </div>
    </div>
  )
}

function Field({
  label,
  error,
  wide = false,
  children,
}: {
  label: string
  error?: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <label className={`sid-login-field ${wide ? 'sid-data-submission-wide' : ''}`}>
      <span className="sid-login-label">{label}</span>
      {children}
      {error && <span className="sid-login-field-error">{error}</span>}
    </label>
  )
}

function SelectField({
  label,
  value,
  onChange,
  error,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  options: Option[]
}) {
  return (
    <Field label={label} error={error}>
      <select
        className="sid-login-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Pilih</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

function FileInput({
  file,
  onChange,
}: {
  file: File | null
  onChange: (file: File | null) => void
}) {
  return (
    <span className="sid-data-submission-file">
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => onChange(event.target.files?.[0] ?? null)}
      />
      {file && <small>{file.name}</small>}
    </span>
  )
}
