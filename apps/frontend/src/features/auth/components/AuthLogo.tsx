// Logo SIDUTama (versi lambang, tanpa tulisan) di kepala kartu halaman masuk,
// daftar, atur ulang kata sandi, dan pengajuan data. Gambarnya transparan dan
// kepala burungnya gelap, jadi ditaruh di pelat putih agar tetap terbaca di
// atas kartu terang maupun kartu kaca gelap (latar foto).
export function AuthLogo() {
  return (
    <div className="sid-login-logo sid-login-logo--brand">
      <img src="/assets/image/Logo-SID-mark.webp" alt="SIDUTama" width={56} height={56} />
    </div>
  )
}
