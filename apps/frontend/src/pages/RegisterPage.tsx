// ==========================================
// RegisterPage.tsx
// Registrasi akun warga - Backend v5.1
// NIK + password + foto wajah dari kamera
// Username dibuat otomatis oleh backend
// Bisa langsung masuk dengan akses terbatas (hanya notifikasi); layanan
// lain terbuka setelah disetujui petugas wilayah (D1)
// ==========================================

import { Link, useNavigate } from 'react-router-dom'

import { ArrowLeft, CheckCircle2, CreditCard, Eye, EyeOff, Lock, UserPlus } from 'lucide-react'

import { CameraCapture } from '@/features/auth/components/CameraCapture'
import { useRegisterForm } from '@/features/auth/hooks/useRegisterForm'
import { useAuthBackground } from '@/features/auth/hooks/useAuthBackground'
import { AuthCopyright } from '@/features/auth/components/AuthCopyright'
import { HAL_BERANDA, HAL_PENGAJUAN_DATA } from '@/lib/constants/routes'
import { AuthLogo } from '@/features/auth/components/AuthLogo'

export default function RegisterPage() {
  const navigate = useNavigate()
  const background = useAuthBackground()

  const {
    formData,
    errors,
    isLoading,
    isSuccess,
    registeredUsername,
    photo,
    setPhoto,
    showPassword,
    showPasswordConfirmation,
    handleChange,
    handleSubmit,
    togglePassword,
    togglePasswordConfirmation,
  } = useRegisterForm()

  if (isSuccess) {
    return (
      <div className={background.className} style={background.style}>
        <div className="sid-login-card">
          <div className="sid-login-logo">
            <CheckCircle2 size={24} />
          </div>

          <div className="sid-login-header">
            <h1 className="sid-login-title">Pendaftaran Terkirim</h1>

            <p className="sid-login-description">
              Anda sudah bisa masuk dengan username di bawah. Selama menunggu verifikasi petugas
              wilayah (RT, RW, Kepala Dusun, atau Staf desa), Anda hanya dapat membuka notifikasi;
              hasil verifikasi dikirim lewat notifikasi. Pengajuan surat terbuka setelah akun
              disetujui.
            </p>
          </div>

          {registeredUsername && (
            <div className="sid-register-username">
              <span className="sid-register-username-label">Username Anda</span>

              <strong>{registeredUsername}</strong>
            </div>
          )}

          {!registeredUsername && (
            <div className="sid-register-success-info">
              Username telah dibuat otomatis oleh sistem. Silakan login menggunakan username Anda.
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              navigate('/login', {
                replace: true,
              })
            }
            className="sid-login-submit"
          >
            <span>Masuk ke Halaman Login</span>

            <UserPlus size={16} />
          </button>

          <div className="sid-login-footer">
            <AuthCopyright />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={background.className} style={background.style}>
      <div className="sid-login-card">
        <AuthLogo />

        <div className="sid-login-header">
          <h1 className="sid-login-title">Daftar Akun Warga</h1>

          <p className="sid-login-description">
            Isi NIK dan kata sandi, lalu ambil foto wajah. Petugas wilayah memeriksa pendaftaran
            sebelum layanan akun terbuka.
          </p>
        </div>

        {errors.general && <div className="sid-login-error">{errors.general}</div>}

        <form onSubmit={handleSubmit} className="sid-login-form">
          {/* NIK */}
          <div className="sid-login-field">
            <label className="sid-login-label">Nomor Induk Kependudukan (NIK)</label>

            <div className="sid-login-input-wrapper">
              <CreditCard size={16} className="sid-login-input-icon" />

              <input
                type="text"
                name="nik"
                value={formData.nik}
                onChange={handleChange}
                maxLength={16}
                inputMode="numeric"
                autoComplete="username"
                placeholder="Masukkan 16 digit NIK"
                className={`sid-login-input sid-login-input-with-left-icon ${
                  errors.nik ? 'sid-login-input-error' : ''
                }`}
              />
            </div>

            {errors.nik && <span className="sid-login-field-error">{errors.nik}</span>}
          </div>

          {/* PASSWORD */}
          <div className="sid-login-field">
            <label className="sid-login-label">Kata Sandi</label>

            <div className="sid-login-input-wrapper">
              <Lock size={16} className="sid-login-input-icon" />

              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                value={formData.password}
                onChange={handleChange}
                autoComplete="new-password"
                placeholder="Masukkan kata sandi"
                className={`sid-login-input sid-login-input-password ${
                  errors.password ? 'sid-login-input-error' : ''
                }`}
              />

              <button
                type="button"
                onClick={togglePassword}
                className="sid-login-password-toggle"
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {errors.password && <span className="sid-login-field-error">{errors.password}</span>}
          </div>

          {/* PASSWORD CONFIRMATION */}
          <div className="sid-login-field">
            <label className="sid-login-label">Konfirmasi Kata Sandi</label>

            <div className="sid-login-input-wrapper">
              <Lock size={16} className="sid-login-input-icon" />

              <input
                type={showPasswordConfirmation ? 'text' : 'password'}
                name="password_confirmation"
                value={formData.password_confirmation}
                onChange={handleChange}
                autoComplete="new-password"
                placeholder="Ulangi kata sandi"
                className={`sid-login-input sid-login-input-password ${
                  errors.password_confirmation ? 'sid-login-input-error' : ''
                }`}
              />

              <button
                type="button"
                onClick={togglePasswordConfirmation}
                className="sid-login-password-toggle"
                aria-label={
                  showPasswordConfirmation
                    ? 'Sembunyikan konfirmasi password'
                    : 'Tampilkan konfirmasi password'
                }
              >
                {showPasswordConfirmation ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {errors.password_confirmation && (
              <span className="sid-login-field-error">{errors.password_confirmation}</span>
            )}
          </div>

          {/* FOTO WAJAH (kamera saja) */}
          <div className="sid-login-field">
            <span className="sid-login-label">Foto Wajah</span>

            <CameraCapture photo={photo} onChange={setPhoto} />

            {errors.photo && <span className="sid-login-field-error">{errors.photo}</span>}
          </div>

          {/* SUBMIT */}
          <button type="submit" disabled={isLoading} className="sid-login-submit">
            <span>{isLoading ? 'Mendaftarkan...' : 'Daftar Sekarang'}</span>

            <UserPlus size={16} />
          </button>
        </form>

        <div className="sid-login-footer">
          {/* Warga yang belum terdata di desa (mis. tidak ikut impor data)
              mengajukan datanya dulu, lalu kembali ke sini untuk daftar. */}
          <p className="sid-login-register-text">
            Data Anda belum diinput desa?
            <Link to={HAL_PENGAJUAN_DATA} className="sid-login-register-button">
              Ajukan data Anda di sini
            </Link>
          </p>

          <p className="sid-login-register-text">
            Sudah punya akun?
            <Link to="/login" className="sid-login-register-button">
              Masuk di sini
            </Link>
          </p>

          <Link to={HAL_BERANDA} className="sid-login-back">
            <ArrowLeft size={14} aria-hidden="true" /> Kembali ke Beranda
          </Link>

          <AuthCopyright />
        </div>
      </div>
    </div>
  )
}
