import { repeaterRowTitle } from './fieldCondition'
import type { ApplicantFamilyMember, SuratField, SuratFormValues } from '../types'

export type HeadChoice = { visible: boolean; candidates: ApplicantFamilyMember[] }

/**
 * Isian kepala keluarga baru (requiredWhenHead): tampil hanya bila kepala
 * keluarga termasuk anggota terpilih di isian acuannya (almarhum, atau
 * anggota yang pindah) dan masih ada anggota yang tinggal sebagai calon.
 * Calonnya anggota selain kepala keluarga dan selain yang terpilih.
 */
export function newHeadChoice(
  field: Pick<SuratField, 'requiredWhenHead'>,
  familyMembers: ApplicantFamilyMember[],
  formData: SuratFormValues | undefined,
): HeadChoice {
  // Satu id, daftar id, atau baris repeater dengan kolom `anggota`.
  const leaving = ([] as unknown[])
    .concat((field.requiredWhenHead ? formData?.[field.requiredWhenHead] : undefined) ?? [])
    .map((item) => (item && typeof item === 'object' ? (item as SuratFormValues).anggota : item))
    .filter(Boolean)
    .map(String)
  const candidates = familyMembers.filter(
    (member) => member.family_role !== 'kepala_keluarga' && !leaving.includes(String(member.id)),
  )
  const headLeaving = familyMembers.some(
    (member) => leaving.includes(String(member.id)) && member.family_role === 'kepala_keluarga',
  )

  return { visible: headLeaving && candidates.length > 0, candidates }
}

/**
 * Syarat `olderThan` ({ field, years }) isian family_member: anggota minimal
 * sekian tahun lebih tua dari acuan di isian itu (anggota KK terpilih atau
 * tanggal). Tanpa acuan atau tanpa tanggal lahir anggota, tidak disaring.
 */
export function isOldEnough(
  member: ApplicantFamilyMember,
  olderThan: SuratField['olderThan'],
  familyMembers: ApplicantFamilyMember[],
  formData: SuratFormValues | undefined,
) {
  if (!olderThan) return true

  const value = formData?.[olderThan.field] as string | undefined

  if (!value || !member.date_of_birth) return true

  const reference =
    familyMembers.find((other) => String(other.id) === String(value))?.date_of_birth ?? value
  const latest = new Date(reference)

  if (Number.isNaN(latest.getTime())) return true

  latest.setFullYear(latest.getFullYear() - olderThan.years)

  return new Date(member.date_of_birth) <= latest
}

/**
 * Pilihan isian family_member: anggota KK (atau calon kepala keluarga baru)
 * yang lolos syarat jenis kelamin, hubungan dalam KK, selisih usia, dan
 * bukan pemohon bila `notSelf`.
 */
export function memberChoices(
  field: Pick<SuratField, 'gender' | 'roles' | 'olderThan' | 'notSelf'>,
  familyMembers: ApplicantFamilyMember[],
  formData: SuratFormValues | undefined,
  headChoice: HeadChoice | null = null,
) {
  return (headChoice?.candidates ?? familyMembers)
    .filter((member) => !field.gender || member.gender === field.gender)
    .filter(
      (member) =>
        !field.roles || (member.family_role !== null && field.roles.includes(member.family_role)),
    )
    .filter((member) => isOldEnough(member, field.olderThan, familyMembers, formData))
    .filter((member) => !field.notSelf || !member.is_self)
}

/**
 * Baris repeater ber-`oneHead` yang `with`-nya isian ini dan sudah memilih
 * Kepala Keluarga (mis. SHDK pasangan saat salah satu anggota sudah kepala
 * keluarga KK baru), sebagai judul barisnya ("Anggota ke-1"). Undefined
 * bila Kepala Keluarga belum dipilih di sana.
 */
export function headTakenBy(
  fieldName: string,
  fields: Pick<SuratField, 'name' | 'oneHead' | 'itemLabel'>[],
  formData: SuratFormValues | undefined,
) {
  for (const field of fields) {
    if (field.oneHead?.with !== fieldName) continue

    const column = field.oneHead.column
    const rows = (formData?.[field.name] as SuratFormValues[] | undefined) ?? []
    const index = rows.findIndex((row) => row?.[column] === 'kepala_keluarga')

    if (index >= 0) return repeaterRowTitle(field.itemLabel, index)
  }

  return undefined
}

/**
 * Pilihan SHDK isian ber-`roleOf`: Suami hanya untuk laki-laki dan Istri
 * hanya untuk perempuan, menurut jenis kelamin orang di acuannya (anggota KK
 * terpilih, isian jenis kelamin L/P, atau `family_head`). Bila jenis
 * kelaminnya belum diketahui (mis. NIK warga lain), semua pilihan tampil dan
 * diperiksa server.
 */
export function roleOptions(
  field: Pick<SuratField, 'roleOf' | 'options'>,
  familyMembers: ApplicantFamilyMember[],
  answers: SuratFormValues | undefined,
) {
  if (!field.roleOf) return field.options

  const value = answers?.[field.roleOf] as string | undefined
  const gender =
    field.roleOf === 'family_head'
      ? familyMembers.find((member) => member.family_role === 'kepala_keluarga')?.gender
      : value !== undefined && ['L', 'P'].includes(value)
        ? value
        : familyMembers.find((member) => String(member.id) === String(value))?.gender

  return field.options.filter(
    (option) =>
      !gender ||
      !(
        (option.value === 'suami' && gender !== 'L') ||
        (option.value === 'istri' && gender !== 'P')
      ),
  )
}
