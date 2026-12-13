import { describe, expect, it } from 'vitest'

import type { User, UserRole } from '@/types'
import {
  canOpenOperatorRoute,
  getOperatorAllowedRoles,
  OPERATOR_ROUTE_CAPABILITIES,
  ROLE_NAVIGATION,
} from './roleNavigation'

describe('operator role navigation', () => {
  it('limits Kasi and Kaur to overview, assigned letters, and read-only citizen data', () => {
    const expectedRoutes = [
      '/admin/operator-desa',
      '/admin/operator-desa/surat',
      '/admin/surat-saya',
      '/admin/data-warga',
      '/admin/data-usaha',
      '/admin/data-cpmi',
    ]

    // Kasi Pemerintahan juga memeriksa pengajuan data penduduk (berhak
    // menambah warga) dan mengelola wilayah serta katalog pekerjaan dan
    // disabilitas/penyakit.
    expect(ROLE_NAVIGATION.kasi_pemerintahan).toEqual([
      ...expectedRoutes.slice(0, 4),
      '/admin/pengajuan-data',
      ...expectedRoutes.slice(4),
      '/admin/kelola-wilayah',
      '/admin/kelola-pekerjaan',
      '/admin/kelola-disabilitas-penyakit',
    ])
    expect(ROLE_NAVIGATION.kaur_tu_umum).toEqual(expectedRoutes)
  })

  it('opens citizen data submissions to Staf SIDUTama and Kasi Pemerintahan only', () => {
    expect(getOperatorAllowedRoles('/admin/pengajuan-data')).toEqual([
      'kasi_pemerintahan',
      'staf_sid',
    ])
  })

  it('gives area officials and village heads their own sidebar pages', () => {
    expect(ROLE_NAVIGATION.rt).toEqual([
      '/admin/rt',
      '/admin/rt/surat',
      '/admin/surat-saya',
      '/admin/rt/data-penduduk',
      '/admin/data-usaha',
      '/admin/data-cpmi',
      '/admin/rt/manajemen-akun',
    ])
    expect(ROLE_NAVIGATION.rw).toContain('/admin/data-usaha')
    expect(ROLE_NAVIGATION.rw).toContain('/admin/data-cpmi')
    expect(ROLE_NAVIGATION.kadus).toContain('/admin/data-usaha')
    expect(ROLE_NAVIGATION.kadus).toContain('/admin/data-cpmi')
    expect(ROLE_NAVIGATION.kepala_desa).toEqual([
      '/admin/kades',
      '/admin/kades/surat',
      '/admin/surat-saya',
      '/admin/kades/data-penduduk',
      '/admin/data-usaha',
      '/admin/data-cpmi',
    ])
    expect(ROLE_NAVIGATION.sekretaris_desa).toEqual(ROLE_NAVIGATION.kepala_desa)
  })

  it('lets Kasi Pemerintahan manage regions and the catalogs with Staf SIDUTama', () => {
    for (const route of [
      '/admin/kelola-wilayah',
      '/admin/kelola-pekerjaan',
      '/admin/kelola-disabilitas-penyakit',
    ]) {
      expect(getOperatorAllowedRoles(route)).toEqual(['kasi_pemerintahan', 'staf_sid'])
      expect(ROLE_NAVIGATION.kasi_pemerintahan).toContain(route)
    }
  })

  it('gives Staf SIDUTama a personal Surat Saya page as well', () => {
    expect(ROLE_NAVIGATION.staf_sid).toContain('/admin/surat-saya')
  })

  it('reserves village administration and configuration routes for Staf SIDUTama', () => {
    const petugasRoutes = ROLE_NAVIGATION.staf_sid

    for (const route of [
      '/admin/manajemen-user',
      '/admin/pengajuan-reset',
      '/admin/pejabat-desa',
      '/admin/kelola-profil-desa',
      '/admin/kelola-berita',
      '/admin/kelola-peraturan',
      '/admin/pengumuman',
      '/admin/halaman-informasi',
      '/admin/pengaturan-persetujuan',
      '/admin/pelanggan-notifikasi',
      '/admin/organisasi/bpd',
      '/admin/organisasi/lembaga',
    ]) {
      expect(petugasRoutes).toContain(route)
      expect(getOperatorAllowedRoles(route)).toEqual(['staf_sid'])
    }
  })

  it('shows Data Usaha Warga only when GET /api/user grants it', () => {
    const user = (role: UserRole, can_view_citizen_businesses?: boolean) =>
      ({ role, can_view_citizen_businesses }) as User

    expect(canOpenOperatorRoute(user('kaur_tu_umum', true), '/admin/data-usaha')).toBe(true)
    expect(canOpenOperatorRoute(user('kasi_pemerintahan', true), '/admin/data-usaha')).toBe(true)
    expect(canOpenOperatorRoute(user('staf_sid', true), '/admin/data-usaha')).toBe(true)
    // Backend menolak (mis. akun nonaktif), atau flag belum dimuat.
    expect(canOpenOperatorRoute(user('kasi_pemerintahan', false), '/admin/data-usaha')).toBe(false)
    expect(canOpenOperatorRoute(user('staf_sid'), '/admin/data-usaha')).toBe(false)
    // Kades/Sekdes dan pejabat wilayah (RT/RW/Kadus yang punya wilayah jabatan).
    for (const role of ['kepala_desa', 'sekretaris_desa', 'rt', 'rw', 'kadus'] as UserRole[]) {
      expect(canOpenOperatorRoute(user(role, true), '/admin/data-usaha')).toBe(true)
    }
    // Pejabat wilayah tanpa wilayah jabatan: backend mengirim flag false.
    expect(canOpenOperatorRoute(user('rt', false), '/admin/data-usaha')).toBe(false)
    // Warga tidak pernah mendapat menunya.
    expect(canOpenOperatorRoute(user('warga', true), '/admin/data-usaha')).toBe(false)
    expect(canOpenOperatorRoute(null, '/admin/data-usaha')).toBe(false)
    // Route lain tetap mengikuti peran saja.
    expect(canOpenOperatorRoute(user('kaur_tu_umum'), '/admin/data-warga')).toBe(true)
  })

  it('shows Data CPMI to village-wide roles and area officials only when GET /api/user grants it', () => {
    const user = (role: UserRole, can_view_migrant_workers?: boolean) =>
      ({ role, can_view_migrant_workers }) as User

    expect(canOpenOperatorRoute(user('kepala_desa', true), '/admin/data-cpmi')).toBe(true)
    expect(canOpenOperatorRoute(user('sekretaris_desa', true), '/admin/data-cpmi')).toBe(true)
    expect(canOpenOperatorRoute(user('kasi_pemerintahan', true), '/admin/data-cpmi')).toBe(true)
    expect(canOpenOperatorRoute(user('kaur_tu_umum', true), '/admin/data-cpmi')).toBe(true)
    // Backend menolak (mis. akun nonaktif), atau flag belum dimuat.
    expect(canOpenOperatorRoute(user('kaur_tu_umum', false), '/admin/data-cpmi')).toBe(false)
    expect(canOpenOperatorRoute(user('staf_sid'), '/admin/data-cpmi')).toBe(false)
    // RT/RW/Kadus: CPMI warga di wilayahnya, bila punya wilayah jabatan.
    for (const role of ['rt', 'rw', 'kadus'] as UserRole[]) {
      expect(canOpenOperatorRoute(user(role, true), '/admin/data-cpmi')).toBe(true)
      expect(canOpenOperatorRoute(user(role, false), '/admin/data-cpmi')).toBe(false)
    }
    // Warga tidak pernah mendapat menunya.
    expect(canOpenOperatorRoute(user('warga', true), '/admin/data-cpmi')).toBe(false)
  })

  it('keeps route capabilities and role navigation in sync', () => {
    for (const [route, allowedRoles] of Object.entries(OPERATOR_ROUTE_CAPABILITIES)) {
      expect(getOperatorAllowedRoles(route)).toEqual(allowedRoles)

      for (const role of allowedRoles) {
        expect(ROLE_NAVIGATION[role]).toContain(route)
      }
    }

    expect(() => getOperatorAllowedRoles('/admin/unknown')).toThrow(
      'Route operator "/admin/unknown" belum memiliki capability role.',
    )
  })
})
