// Logo SIDUTama di kepala kartu halaman masuk, daftar, dan atur ulang kata
// sandi. Gambarnya berlatar putih, jadi tampil di pelat putih yang tetap
// terbaca di atas kartu terang maupun kartu kaca gelap (latar foto).
export function AuthLogo() {
  return (
    <div className="sid-login-logo sid-login-logo--brand">
      <img src="/assets/image/Logo-SID-mark.webp" alt="SIDUTama" width={56} height={56} />
    </div>
  )
}
