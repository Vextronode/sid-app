import { describe, expect, it } from 'vitest'
import type { UserRole } from '@/types'

import { getNotificationTarget } from './notificationTarget'

describe('getNotificationTarget', () => {
  const context = { letter_id: 'abc-123', status: 'rt_approved' }

  it.each<[UserRole, string]>([
    ['warga', '/surat-saya/daftar?surat=abc-123'],
    ['rt', '/admin/rt/surat?surat=abc-123'],
    ['rw', '/admin/rw/surat?surat=abc-123'],
    ['kadus', '/admin/kadus/surat?surat=abc-123'],
    ['kepala_desa', '/admin/kades/surat?surat=abc-123'],
    ['sekretaris_desa', '/admin/kades/surat?surat=abc-123'],
    ['kasi_pemerintahan', '/admin/operator-desa/surat?surat=abc-123'],
    ['kaur_tu_umum', '/admin/operator-desa/surat?surat=abc-123'],
    ['staf_sid', '/admin/operator-desa/surat?surat=abc-123'],
  ])('opens the letter on the list page of %s', (role, expected) => {
    expect(getNotificationTarget(role, context)).toBe(expected)
  })

  it('sends signature requests to the profile page instead of the letter', () => {
    const request = { letter_id: 'abc-123', status: 'signature_requested' }

    expect(getNotificationTarget('warga', request)).toBe('/profil#permintaan-saksi')
    expect(getNotificationTarget('rt', request)).toBe('/admin/profil#permintaan-saksi')
  })

  it('opens the matching Manajemen Akun section for account requests', () => {
    const registration = { status: 'account_registration_submitted' }
    const photo = { status: 'profile_photo_requested' }

    expect(getNotificationTarget('rt', registration)).toBe(
      '/admin/rt/manajemen-akun?bagian=aktivasi',
    )
    expect(getNotificationTarget('staf_sid', registration)).toBe(
      '/admin/manajemen-user?bagian=aktivasi',
    )
    expect(getNotificationTarget('kadus', photo)).toBe('/admin/kadus/manajemen-akun?bagian=foto')
    expect(getNotificationTarget('warga', photo)).toBeNull()
  })

  it('sends profile photo decisions to the profile page', () => {
    expect(getNotificationTarget('warga', { status: 'profile_photo_rejected' })).toBe('/profil')
    expect(getNotificationTarget('warga', { status: 'profile_photo_approved' })).toBe('/profil')
  })

  it('opens a new citizen data submission for its reviewers only', () => {
    const context = { status: 'citizen_data_submission_submitted', citizen_data_submission_id: 7 }
    expect(getNotificationTarget('staf_sid', context)).toBe('/admin/pengajuan-data?pengajuan=7')
    expect(getNotificationTarget('kasi_pemerintahan', context)).toBe(
      '/admin/pengajuan-data?pengajuan=7',
    )
    expect(getNotificationTarget('rt', context)).toBeNull()
  })

  it('sends account registration decisions to the warga home page', () => {
    for (const status of [
      'account_registration_approved',
      'account_registration_rejected',
      'account_registration_banned',
    ]) {
      expect(getNotificationTarget('warga', { status })).toBe('/surat-saya')
    }
  })

  it('sends Cimart decisions to Usaha Saya on the profile page', () => {
    expect(getNotificationTarget('warga', { status: 'cimart_accepted' })).toBe('/profil#usaha-saya')
    expect(getNotificationTarget('warga', { status: 'cimart_rejected' })).toBe('/profil#usaha-saya')
    expect(getNotificationTarget('rt', { status: 'cimart_rejected' })).toBe(
      '/admin/profil#usaha-saya',
    )
  })

  it('opens Pengajuan Reset for password reset requests, only for Staf SIDUTama', () => {
    const resetContext = { status: 'password_reset_requested', password_reset_request_id: 7 }

    expect(getNotificationTarget('staf_sid', resetContext)).toBe('/admin/pengajuan-reset')
    expect(getNotificationTarget('kasi_pemerintahan', resetContext)).toBeNull()
  })

  it('opens the public home page for SIGAP disaster alerts, for every role', () => {
    const alert = { status: 'disaster_alert', alert_id: 'a-1', level: 'awas' }

    expect(getNotificationTarget('warga', alert)).toBe('/')
    expect(getNotificationTarget('staf_sid', alert)).toBe('/')
    expect(getNotificationTarget('rt', alert)).toBe('/')
  })

  it('no longer routes signature reset notifications (feature removed)', () => {
    expect(getNotificationTarget('staf_sid', { status: 'signature_reset_requested' })).toBeNull()
    expect(getNotificationTarget('warga', { status: 'signature_reset_approved' })).toBeNull()
  })

  it("opens an official's own letter in Surat Saya, but never for warga", () => {
    const own = { ...context, is_applicant: true }

    expect(getNotificationTarget('rt', own)).toBe('/admin/surat-saya?surat=abc-123')
    expect(getNotificationTarget('kasi_pemerintahan', own)).toBe('/admin/surat-saya?surat=abc-123')
    expect(getNotificationTarget('warga', own)).toBe('/surat-saya/daftar?surat=abc-123')
    expect(getNotificationTarget('staf_sid', own)).toBe('/admin/surat-saya?surat=abc-123')
  })

  it.each(['letter_expiring_soon', 'letter_expired'])(
    'opens the expiring letter %s for its applicant',
    (status) => {
      const reminder = { letter_id: 'abc-123', status, is_applicant: true, reminder_days: 7 }

      expect(getNotificationTarget('warga', reminder)).toBe('/surat-saya/daftar?surat=abc-123')
      expect(getNotificationTarget('kepala_desa', reminder)).toBe('/admin/surat-saya?surat=abc-123')
    },
  )

  it('returns null when there is nothing to open', () => {
    expect(getNotificationTarget('warga', { status: 'info' })).toBeNull()
    expect(getNotificationTarget('warga', undefined)).toBeNull()
    expect(getNotificationTarget(undefined, context)).toBeNull()
    // Peran di luar UserRole sengaja diuji: tidak ada tujuan.
    expect(getNotificationTarget('peran_baru' as UserRole, context)).toBeNull()
  })
})
