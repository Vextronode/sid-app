import type { Citizen, Letter } from '@/types'
import { getLetterProgress, LETTER_STAGES } from './letterProgress'
import type { ProgressLetter } from './letterProgress'

// Langkah UI (dari 1): 1 = Diajukan, 2 = RT, 3 = Kepala/Sekretaris Desa,
// 4 = Surat terbit.
export type LetterTrackingState = {
  currentStep: number
  rejectedStep: number | null
  completed: boolean
}

// Pemohon: NIK tersamar dan alamat dari data warganya bila dimuat.
type ApplicantLetter = Partial<Pick<Letter, 'applicant_nik_masked'>> & {
  citizen?: (Pick<Citizen, 'id'> & Partial<Pick<Citizen, 'nik_masked' | 'address'>>) | null
}

/**
 * Posisi surat di timeline empat tahap (popup detail), diturunkan dari
 * getLetterProgress supaya sama dengan jalur di daftar dan halaman Surat
 * Saya: surat "Menunggu" sedang di tahap RT (pengajuannya sudah selesai),
 * surat yang menunggu saksi masih di tahap Diajukan.
 */
export function getLetterTrackingState(
  letter: ProgressLetter | null | undefined,
): LetterTrackingState {
  const progress = getLetterProgress(letter)

  if (progress.current >= LETTER_STAGES.length) {
    return { currentStep: LETTER_STAGES.length, rejectedStep: null, completed: true }
  }

  const step = progress.current + 1

  return { currentStep: step, rejectedStep: progress.rejected ? step : null, completed: false }
}

export function getApplicantNik(letter: ApplicantLetter | null | undefined) {
  return letter?.applicant_nik_masked ?? letter?.citizen?.nik_masked ?? '-'
}

export function getApplicantAddress(letter: ApplicantLetter | null | undefined) {
  return letter?.citizen?.address ?? '-'
}
