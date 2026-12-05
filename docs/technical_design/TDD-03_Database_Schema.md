# TECHNICAL DESIGN DOCUMENT — BAGIAN 3
## SISTEM INFORMASI DESA - DESA CIBENDA
### Desain Database

| Atribut Dokumen | Keterangan |
|---|---|
| Bagian | 3 dari 5 (+ Appendix) |
| Status | v5.3 — diselaraskan ke migration 2026-12-01 (dicek 2026-12-05) |
| Cakupan | ERD, definisi tabel & atribut (41 tabel domain inti + 3 tabel operasional), indexing strategy, strategi enkripsi |
| Tabel Next Dev / Tahap 2 (letter_hashes, village_assets, dst) | Lihat `TDD-06_Appendix.md` |
| Dokumen terkait | `TDD-01_Overview_Scope_Roles.md`, `TDD-02_UseCase_Descriptions.md`, OpenAPI Spec v5.3, `SID-ARCH-BE-001` |

> **v5.3:** `letter_categories` di-drop beserta `letter_types.category_id`, `approval_flows.category_id`, dan `letter_types.verification_type`. Jenis surat kini membawa definisi isian, aksi data, slot tanda tangan, dokumen pendukung, dan kode klasifikasi. Tabel baru: `letter_attachments`, `user_signatures`, `letter_signatures`, `signature_blocks`, `official_position_types`, `news_categories`, `news_category_news`, `push_subscriptions`. `letters` mendapat snapshot & kolom fulfillment; `villages` mendapat kolom kop surat & tampilan publik; `officials.position` menjadi VARCHAR.

> **2026-12-05:** Kolom pribadi pengajuan data penduduk ikut dienkripsi (migration `2026_12_05_090000_encrypt_personal_columns_in_citizen_data_submissions`): `citizen_data_submissions.family_address` serta `place_of_birth`, `date_of_birth`, `father_name_text`, `mother_name_text` di `citizen_data_submission_members` (kolom anggota menjadi TEXT). `blind-index:rehash` kini juga menghitung ulang `no_kk_hash`/`nik_hash` kedua tabel. Pengajuan yang sudah diputuskan dihapus `citizen-data-submissions:prune` (harian) setelah 90 hari.

> **2026-12-01:** Tabel baru `citizen_data_submissions` dan `citizen_data_submission_members` (pengajuan data penduduk dari halaman publik oleh warga yang belum terdata; lihat 2.6). `citizens.data_source` mendapat nilai `pengajuan_online`. Pendaftar online yang akunnya belum aktif kini bisa login dengan akses terbatas (tanpa perubahan skema; ditentukan dari `account_registrations` terakhir).

> **2026-11-19:** Tabel permintaan akun warga didokumentasikan: `account_registrations` (aktivasi akun pendaftaran online), `profile_photo_requests` (ganti foto profil), `password_reset_requests` (lupa kata sandi tanpa email). `push_subscriptions` mendapat kolom pemantauan `device_label`, `last_success_at`, `last_failed_at`. Akun hasil register dibuat nonaktif sampai disetujui.

> **2026-11-12:** Tabel baru `citizen_businesses` (data usaha dari SKU A01 dan status pendaftaran pedagang Cimart).

> **2026-11-18:** Tabel baru `migrant_workers` (Data CPMI dari layanan Pendataan Calon Pekerja Migran Indonesia F11, satu baris per keberangkatan). F11 adalah jenis layanan pertama dengan `letter_types.produces_letter = false`: hasilnya data, bukan surat.

> **2026-11-17:** Tabel baru `integration_clients` (aplikasi pihak ketiga pemilik token API integrasi, mis. Cimart). Token-nya baris `personal_access_tokens` dengan `tokenable_type = App\Models\IntegrationClient`. Tabel baru `disaster_alerts` (peringatan bencana dari SIGAP).

> **2026-10-31:** TTD digital dihapus: tabel `user_signatures` dan `signature_reset_requests` di-drop; kolom `villages.stamp_img`, `officials.signature_img`, `officials.stamp_img`, `letter_types.signature_slots`, `letter_signatures.user_signature_id`/`attachment_id` dihapus; `letter_signatures` kini hanya saksi (`signer_type = witness`, method `consent`/`rt_check`/`manual`); kind `wet_signature` di `letter_attachments` tidak dipakai lagi.

---

## 1. Entity Relationship Diagram (ERD)

⚠ Diagram tersedia di file terpisah (ERD v8 — Core [1/2] dan Pendukung [2/2], PlantUML) di `docs/diagram/code/erd/`.

ERD mencakup 41 tabel domain inti beserta tabel operasional `activity_log` dan `push_subscriptions` (diperbarui 2026-12-05). Sumber kebenaran adalah migration di `apps/backend/database/migrations/`.

---

## 2. Definisi Tabel & Atribut

### 2.1. Wilayah

**Tabel: villages**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | UUID | PK | Primary key |
| name | VARCHAR(100) | NOT NULL | Nama desa |
| code | VARCHAR(20) | UNIQUE, NOT NULL | Kode desa resmi |
| head_name | VARCHAR(100) | NULL | Nama kepala desa |
| address | VARCHAR(255) | NULL | Alamat kantor desa |
| phone | VARCHAR(20) | NULL | Nomor telepon |
| area_ha | DECIMAL(10,3) | NULL | Luas wilayah (hektare), diisi Staf SIDUTama |
| logo | VARCHAR(255) | NULL | Path aset frontend (`/assets/...`, dari seeder) atau path unggahan di disk public (`village-media/{id}/...`) |
| hero_image | VARCHAR(255) | NULL | Foto beranda; aturan nilai sama dengan `logo` |
| hero_photo_credit | VARCHAR(100) | NULL | Kredit foto beranda |
| office_hours | VARCHAR(100) | NULL | Jam layanan kantor desa |
| welcome_message | TEXT | NULL | Sambutan Kepala Desa di beranda; NULL = blok tidak tampil |
| latitude | DECIMAL(10,7) | NULL | Lintang titik kantor desa (link "Buka di peta" Google Maps) |
| longitude | DECIMAL(10,7) | NULL | Bujur titik kantor desa |
| expiry_reminder_send_at | TIME | NOT NULL, DEFAULT 09:00:00 | Jam kirim pengingat masa berlaku surat (jam bulat 06:00–21:00), diatur Staf SIDUTama di halaman Alur & Jenis Surat. Bukan data profil publik: tidak ikut `VillageResource` |
| history | TEXT | NULL | Sejarah desa untuk profil publik |
| vision | TEXT | NULL | Visi desa |
| mission | TEXT | NULL | Misi desa |
| district | VARCHAR(100) | NULL | Kecamatan (kop surat) |
| regency | VARCHAR(100) | NULL | Kabupaten (kop surat) |
| province | VARCHAR(100) | NULL | Provinsi (kop surat) |
| postal_code | VARCHAR(10) | NULL | Kode pos |
| area_code | VARCHAR(8) | NULL | Kode wilayah Dukcapil (mis. 32182008), tercetak di formulir Layanan Kependudukan (F-2.01); berbeda dengan `code` (kode desa Kemendagri) |
| email | VARCHAR(150) | NULL | Email kantor desa |
| created_at | TIMESTAMP | NULL | Waktu dibuat |
| updated_at | TIMESTAMP | NULL | Waktu diperbarui |

Identitas desa (nama, kontak, logo, kop) dibaca frontend dan PDF dari tabel ini; tidak di-hardcode. Perubahan baris desa menggugurkan cache halaman publik.

**Tabel: hamlets** (dusun)

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL | Desa pemilik dusun |
| name | VARCHAR(255) | NOT NULL | Nama dusun |
| code | VARCHAR(255) | NOT NULL | Kode dusun; unik dalam satu desa (`UNIQUE(village_id, code)`) |
| is_active | BOOLEAN | DEFAULT true | Status aktif |
| created_at, updated_at | TIMESTAMP | NULL | |

5 Dusun Desa Cibenda: Patrol, Sinargalih, Cibenda, Budiasih, Sucen — di-seed saat instalasi.

**Tabel: rws**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| hamlet_id | BIGINT | FK → hamlets.id, NOT NULL | Dusun yang menaungi |
| village_id | UUID | FK → villages.id, NOT NULL | Desa pemilik RW |
| number | VARCHAR(255) | NOT NULL | Nomor RW |
| is_active | BOOLEAN | DEFAULT true | |
| created_at, updated_at | TIMESTAMP | NULL | |

**Tabel: rts**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| rw_id | BIGINT | FK → rws.id, NOT NULL | RW yang menaungi |
| village_id | UUID | FK → villages.id, NOT NULL | Desa pemilik RT |
| number | VARCHAR(255) | NOT NULL | Nomor RT |
| is_active | BOOLEAN | DEFAULT true | |
| created_at, updated_at | TIMESTAMP | NULL | |

Hierarki wilayah: `villages → hamlets → rws → rts`.

### 2.2. Pengguna & Jabatan Struktural

**Tabel: users**

Password menggunakan Argon2id. Seluruh role sistem disimpan di tabel ini.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | UUID | PK | Primary key |
| name | VARCHAR(255) | NOT NULL | Nama lengkap pengguna |
| username | VARCHAR(30) | UNIQUE, NOT NULL | Identifier login; dibuat saat registrasi dan dapat diubah di profil |
| email | VARCHAR(255) | UNIQUE, NULL | Email opsional; bukan identifier login |
| photo_img | VARCHAR(255) | NULL | Path foto profil akun di disk public (`user-photos/{village_id}/...`). Hanya dipakai selama role `warga`; diisi dari foto pendaftaran saat aktivasi disetujui, diganti lewat permintaan ganti foto yang disetujui petugas wilayah, atau langsung oleh Staf SIDUTama. Akun yang menjabat memakai `officials.photo_img` |
| password | VARCHAR(255) | NOT NULL | Hash Argon2id |
| must_change_password | BOOLEAN | DEFAULT false | Memaksa penggantian setelah reset password sementara |
| role | ENUM | NULL | `warga` \| `rt` \| `rw` \| `kadus` \| `kasi_pemerintahan` \| `kaur_tu_umum` \| `staf_sid` \| `kepala_desa` \| `sekretaris_desa`. Nullable di migration; diisi saat registrasi atau assignment jabatan |
| village_id | UUID | FK → villages.id, NULL | NULL untuk akun lintas desa |
| citizen_id | UUID | FK → citizens.id, NULL | Link ke data kependudukan; NULL untuk akun teknis tanpa data kependudukan |
| is_active | BOOLEAN | NOT NULL | Status akun aktif/nonaktif; tidak ada default di migration, wajib diisi saat create. Akun hasil register online dibuat `false` sampai aktivasinya disetujui (`account_registrations`); selama pendaftaran terakhirnya menunggu, atau ditolak tetapi NIK belum diblokir, akun itu boleh login dengan akses terbatas |
| email_verified_at | TIMESTAMP | NULL | |
| remember_token | VARCHAR(100) | NULL | |
| created_at, updated_at | TIMESTAMP | | |

- `sekretaris_desa`: diberikan saat Staf SIDUTama assign jabatan Sekdes di `officials`. Scope dashboard identik `kepala_desa`. Saat rotasi jabatan Sekdes, `users.role` otomatis diupdate.
- `kadus`: tetap ada di ENUM untuk kompatibilitas akun (login/logout/lihat status), tidak lagi punya relevansi terhadap `flow_steps.approver_position`.
- `staf_sid`: staf pemegang aplikasi desa (dulu `petugas_desa`), hanya satu aktif per desa dan diganti lewat rotasi. Label tampilannya "Staf {nama aplikasi}" dari `config('sid.app_name')` (env `SID_APP_NAME`), sehingga nama aplikasi dapat diganti tanpa mengubah data.

**Tabel: citizens**

Kolom `nik` dienkripsi dengan cast Laravel `encrypted`; `address` disimpan sebagai teks biasa. Pencarian NIK menggunakan blind index berkunci (HMAC-SHA256 dengan `BLIND_INDEX_KEY`, lihat "Blind Index NIK dan No KK"): `nik_hash` untuk NIK lengkap, `nik_prefix6_hash` dan `nik_prefix12_hash` untuk pencarian sebagian di Data Penduduk. Setiap warga tercatat (lokal maupun pendatang) **selalu** punya NIK terverifikasi — tidak ada kategori "warga Non-NIK".

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | UUID | PK | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL | |
| nik | TEXT | NOT NULL | AES-256 encrypted |
| nik_hash | VARCHAR(255) | UNIQUE, NOT NULL | Blind index NIK lengkap (HMAC-SHA256, label `nik:full`) |
| nik_prefix6_hash | VARCHAR(64) | NULL, INDEX | Blind index 6 digit awal NIK / kode kecamatan (`nik:prefix6`); dapat dipotong lewat `BLIND_INDEX_PREFIX_BITS` |
| nik_prefix12_hash | VARCHAR(64) | NULL, INDEX | Blind index 12 digit awal NIK / kode wilayah + tanggal lahir (`nik:prefix12`); dapat dipotong |
| name | VARCHAR(100) | NOT NULL | |
| date_of_birth | DATE | NOT NULL | |
| place_of_birth | VARCHAR(100) | NULL | |
| gender | ENUM('L','P') | NOT NULL | |
| address | TEXT | NOT NULL | Alamat domisili (tidak memakai cast enkripsi pada model) |
| rt_id | BIGINT | FK → rts.id, NULL | |
| hamlet_id | BIGINT | FK → hamlets.id, NULL | |
| marital_status | ENUM | NULL | `belum_kawin` \| `kawin` \| `kawin_belum_tercatat` \| `cerai_hidup` \| `cerai_hidup_belum_tercatat` \| `cerai_mati` (belum tercatat: nikah siri/adat atau cerai tanpa putusan, dengan SPTJM F-1.05; pilihan SIAK Disdukcapil) |
| occupation_id | BIGINT | FK → occupations.id, NULL, ON DELETE RESTRICT | Pekerjaan baku desa; NULL = belum diisi. Kesamaan desa divalidasi di aplikasi, bukan FK |
| religion | ENUM | NULL | `islam` \| `kristen` \| `katolik` \| `hindu` \| `buddha` \| `konghucu` |
| last_education | ENUM | NULL | `tidak_sekolah` \| `sd` \| `smp` \| `sma` \| `diploma` \| `s1` \| `s2` \| `s3` |
| domicile_status | ENUM | NOT NULL, DEFAULT 'menetap' | `menetap` \| `merantau_dalam_negeri` \| `merantau_luar_negeri` \| `tki`. Murni informatif, tidak mempengaruhi hak akses |
| current_domicile | VARCHAR(150) | NULL | Alamat domisili saat ini jika tidak menetap |
| family_id | UUID | FK → families.id, NULL | NULL = belum/tidak tergabung KK manapun |
| family_role | ENUM | NULL | SHDK resmi Disdukcapil: `kepala_keluarga` \| `suami` \| `istri` \| `anak` \| `menantu` \| `cucu` \| `orang_tua` \| `mertua` \| `famili_lain` \| `pembantu` \| `lainnya` |
| father_id | UUID | FK → citizens.id, NULL | Self-reference, untuk fitur pohon keluarga |
| mother_id | UUID | FK → citizens.id, NULL | Self-reference |
| father_name_text | VARCHAR(255) | NULL | Fallback teks bebas jika `father_id` NULL |
| mother_name_text | VARCHAR(255) | NULL | Fallback teks bebas jika `mother_id` NULL |
| blood_type | ENUM | NULL | `A` \| `B` \| `AB` \| `O` \| `tidak_tahu` |
| residency_type | ENUM | NOT NULL, DEFAULT 'lokal' | `lokal` \| `pendatang`. Pembeda murni kolom, **bukan** tabel/entitas terpisah |
| origin_region | VARCHAR(255) | NULL | Relevan jika `residency_type='pendatang'` |
| title_front | VARCHAR(30) | NULL | Gelar depan (F-1.01 kolom 3) |
| title_back | VARCHAR(30) | NULL | Gelar belakang (F-1.01 kolom 4) |
| birth_certificate_number | TEXT | NULL | No. akta lahir, **terenkripsi** (cast `encrypted`) |
| marriage_certificate_number | TEXT | NULL | No. akta perkawinan/buku nikah, **terenkripsi** |
| marriage_date | DATE | NULL | Tanggal perkawinan |
| divorce_certificate_number | TEXT | NULL | No. akta perceraian, **terenkripsi** |
| divorce_date | DATE | NULL | Tanggal perceraian |
| has_disorder | BOOLEAN | NOT NULL DEFAULT false | Kelainan fisik & mental (F-1.01 kolom 28) |
| disability | TEXT | NULL | Penyandang cacat (F-1.01 kolom 29), **terenkripsi**; dikosongkan bila `has_disorder` false |
| data_source | ENUM | NOT NULL, DEFAULT 'manual_input_desa' | `manual_input_desa` \| `import_excel` \| `dukcapil_sync` \| `pengajuan_online` (warga dari pengajuan data penduduk publik yang disetujui; ditambahkan migration `2026_12_01_085900`, di PostgreSQL lewat penggantian CHECK constraint `citizens_data_source_check`) |
| last_verified_at | TIMESTAMP | NULL | Kapan terakhir dicocokkan dengan dokumen fisik |
| sync_status | ENUM | NULL | `synced` \| `pending` \| `conflict` |
| is_active | BOOLEAN | DEFAULT true | |
| created_at, updated_at | TIMESTAMP | NULL | |

> Kolom `no_kk` **dihapus total** dari tabel ini, dipindah ke tabel `families.no_kk`.

**Tabel: families** (Kartu Keluarga)

Sengaja dibuat tipis — hanya berisi data yang sama untuk semua anggota keluarga.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | UUID | PK | Primary key |
| no_kk | TEXT | NOT NULL | AES-256 encrypted |
| no_kk_hash | VARCHAR(255) | UNIQUE, NOT NULL | Blind index No KK lengkap (HMAC-SHA256, label `no_kk:full`), pola sama seperti `nik`/`nik_hash` |
| family_address | TEXT | NOT NULL | AES-256 encrypted, alamat resmi sesuai dokumen KK |
| family_status | ENUM | NOT NULL, DEFAULT 'aktif' | `aktif` \| `pindah` \| `bubar` |
| village_id | UUID | FK → villages.id, NOT NULL | |
| rt_id | BIGINT | FK → rts.id, NULL | |
| rw_id | BIGINT | FK → rws.id, NULL | |
| hamlet_id | BIGINT | FK → hamlets.id, NULL | |
| created_at, updated_at | TIMESTAMP | NULL | |

Kepala keluarga tidak disimpan sebagai kolom di `families`; ia diturunkan dari anggota aktif dengan `citizens.family_role = 'kepala_keluarga'`, sehingga selalu ikut berubah saat susunan KK diubah (Data Penduduk maupun Terapkan pisah KK/ganti kepala).

**Tabel: occupations**

Daftar pekerjaan baku per desa; bukan ENUM database agar dapat dikelola Staf SIDUTama. Nama unik tanpa membedakan huruf besar/kecil dalam satu desa, dijamin oleh unique index `LOWER(name)` dan validasi aplikasi.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL | Desa pemilik referensi pekerjaan |
| name | VARCHAR(100) | NOT NULL | Unik case-insensitive dalam desa |
| is_active | BOOLEAN | DEFAULT true | Pekerjaan nonaktif tidak tersedia untuk pemilihan baru |
| sort_order | UNSIGNED INT | DEFAULT 0 | Urutan tampilan |
| created_at, updated_at | TIMESTAMP | NULL | |

`citizens.occupation_id` mengacu ke pekerjaan yang sama desanya dengan warga; aturan kesamaan desa dijaga di aplikasi. FK `RESTRICT` melindungi data yang terpakai. Penghapusan melalui aplikasi menghasilkan HTTP 409 bila masih dipakai; saran respons adalah menonaktifkan pekerjaan. Seeder menyediakan `Tidak bekerja`, `Pelajar/Mahasiswa`, dan `Ibu rumah tangga` untuk tiap desa.

**Tabel: family_socioeconomics**

Relasi 1:1 opsional dengan `families`; tidak ada data penghasilan individu.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| family_id | UUID | FK → families.id, UNIQUE NOT NULL, ON DELETE CASCADE | Satu baris survei per KK |
| household_income_range | ENUM | NULL | `<1jt` \| `1-3jt` \| `3-5jt` \| `5-10jt` \| `>10jt`; pendapatan rumah tangga |
| house_ownership_status | ENUM | NULL | `milik_sendiri` \| `sewa` \| `menumpang` \| `dinas` |
| water_source | ENUM | NULL | `pdam` \| `sumur` \| `sungai` \| `lainnya` |
| electricity_source | ENUM | NULL | `pln` \| `non_pln` \| `tidak_ada` |
| dependents_count | INT | NULL | Jumlah tanggungan |
| productive_assets | JSON | NULL | Aset produktif |
| surveyed_at | TIMESTAMP | NULL | |
| surveyed_by | UUID | FK → users.id, NULL, ON DELETE SET NULL | Petugas yang melakukan survei |
| created_at, updated_at | TIMESTAMP | NULL | |

Baris belum ada sampai KK disurvei; survei ulang menimpa data sebelumnya. Tidak ada kolom `village_id` karena scope mengikuti `families.village_id`. Warga tanpa KK tidak memiliki record sosio-ekonomi melalui model ini. Definisi periode penghasilan belum ditetapkan. Data tidak dienkripsi; keputusan enkripsi belum final.

**Tabel: officials**

Rekam jejak jabatan struktural desa per periode. Digunakan untuk resolusi wilayah saat routing notifikasi dan approval. Saat rotasi jabatan: INSERT baru + UPDATE `ended_at` lama, data `citizens` tidak disentuh.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| citizen_id | UUID | FK → citizens.id, NOT NULL | Warga yang menjabat |
| user_id | UUID | FK → users.id, NULL | Akun sistem pejabat; NULL untuk jabatan tanpa akun |
| position | VARCHAR(50) | NOT NULL | Nilai enum aplikasi `OfficialPosition` (jabatan berakun: `kepala_desa`, `sekretaris_desa`, `rt`, `rw`, `kadus`, `kasi_pemerintahan`, `kaur_tu_umum`, `staf_sid`) atau `code` dari `official_position_types` desa (jabatan tanpa akun). Divalidasi rule `ValidOfficialPosition`, bukan ENUM DB |
| village_id | UUID | FK → villages.id, NULL | |
| rt_id | BIGINT | FK → rts.id, NULL | Diisi untuk jabatan RT |
| rw_id | BIGINT | FK → rws.id, NULL | Diisi untuk jabatan RW |
| hamlet_id | BIGINT | FK → hamlets.id, NULL | Diisi untuk jabatan Kadus |
| photo_img | VARCHAR(255) | NULL | Path foto di disk public (`official-photos/{village_id}/...`); wajib diunggah saat promote/rotate/store, tampil di Profil Desa publik |
| phone_wa | VARCHAR(255) | NULL | Untuk fitur Hubungi Kami |
| started_at | DATE | NOT NULL | |
| ended_at | DATE | NULL | NULL = masih aktif |
| term_ends_at | DATE | NULL | Informasi akhir masa jabatan; tidak memicu demote otomatis |
| is_active | BOOLEAN | DEFAULT true | |
| notes | TEXT | NULL | |
| created_at, updated_at | TIMESTAMP | NULL | |

- `user_id`: NULL untuk jabatan tanpa akun (jenis dari `official_position_types`). Sekdes punya akun — `user_id` NOT NULL dengan `users.role = 'sekretaris_desa'`.
- `kadus` tetap jabatan struktural non-approval dan **tidak** direferensikan `flow_steps.approver_position`.
- Index tambahan (migration performa): `idx_officials_user`, `idx_officials_citizen`, `idx_officials_village_position (village_id, position, is_active)`, `idx_officials_rt`.

**Pemetaan officials.position → users.role:**

| officials.position | users.role | user_id |
|---|---|---|
| kepala_desa | kepala_desa | NOT NULL |
| kasi_pemerintahan | kasi_pemerintahan | NOT NULL |
| kaur_tu_umum | kaur_tu_umum | NOT NULL |
| kadus | kadus | NOT NULL |
| staf_sid | staf_sid | NOT NULL |
| rw | rw | NOT NULL |
| rt | rt | NOT NULL |
| sekretaris_desa | sekretaris_desa | NOT NULL |
| `code` jenis jabatan tanpa akun (seed: kasi_kesejahteraan, kasi_pelayanan, kaur_perencanaan, kaur_keuangan, staf_sipades, staf_siskeudes) | — (role akun tidak berubah) | NULL |

**Tabel: official_position_types**

Jenis jabatan desa **tanpa akun** yang dikelola Staf SIDUTama. Jabatan berakun tetap di enum aplikasi dan tidak disimpan di sini.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | |
| village_id | UUID | FK → villages.id, NOT NULL, ON DELETE CASCADE | |
| code | VARCHAR(50) | NOT NULL, `UNIQUE(village_id, code)` | Dibuat dari label (slug `_`) saat create; tidak dapat diubah karena disimpan di `officials.position`; tidak boleh bentrok dengan jabatan berakun |
| label | VARCHAR(100) | NOT NULL | Nama tampilan |
| is_single_occupant | BOOLEAN | DEFAULT true | true = hanya satu pemegang aktif per desa |
| sort_order | INT | DEFAULT 0 | Urutan di Profil Desa publik |
| is_active | BOOLEAN | DEFAULT true | Nonaktif ditolak (409) selama masih dijabat |
| created_at, updated_at | TIMESTAMP | NULL | |

Hapus ditolak (409) bila pernah dipakai pejabat mana pun (termasuk riwayat). Seeder `OfficialPositionTypeSeeder` mengisi 6 jenis default per desa.

### 2.3. Pipeline Approval Surat (Config over Code)

> Tabel `letter_categories` **sudah di-drop** (migration `2026_10_10_090000_replace_letter_categories_with_type_properties`). Flow yang tidak pernah dipakai dan tidak memiliki step dihapus pada migration yang sama. Perilaku per jenis surat kini diturunkan dari kolom `letter_types` (S2.3 di bawah).

**Tabel: approval_flows**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL | Desa pemilik flow |
| name | VARCHAR(150) | NOT NULL | Seed: `RT-Kades/Sekdes (2 Tahap)` |
| description | TEXT | NULL | |
| is_active | BOOLEAN | DEFAULT true | Hanya flow aktif yang dikembalikan `GET /approval-flows` |
| created_at, updated_at | TIMESTAMP | NULL | |

Flow diset developer lewat `ApprovalFlowSeeder` (satu flow per desa); API hanya membaca.

**Tabel: flow_steps**

Urutan approver per flow.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| flow_id | BIGINT | FK → approval_flows.id, NOT NULL | |
| step_order | INT | NOT NULL | Urutan step dalam flow |
| approver_position | ENUM | NOT NULL | DB enum memuat `rt`, `kepala_desa`, `sekretaris_desa`, `kasi_pemerintahan`, `kaur_tu_umum`; flow baru hanya menerima `rt` dan `kepala_desa`, final harus `kepala_desa` |
| is_final | BOOLEAN | DEFAULT false | true jika step ini step terakhir |
| created_at, updated_at | TIMESTAMP | NULL | |

Constraint: `UNIQUE(flow_id, step_order)`

⚠ **Penting:** `rw` dan `kadus` **tidak pernah** muncul sebagai `approver_position` di tabel ini. RW ditangani sebagai side-effect notifikasi, bukan step approval formal. Kadus tidak lagi bagian dari alur approval surat.

**Tabel: letter_types**

Master data jenis surat. Struktur (template, isian, aksi data, flow) diisi developer lewat `LetterTypeSeeder`; Staf SIDUTama hanya mengubah `validity_days`, `category` (menentukan `assigned_role`), `is_active` (`LetterType::VILLAGE_SETTING_COLUMNS`). `sid:sync-reference-data` membuat jenis surat baru dan memperbarui struktur jenis surat yang ada tanpa menimpa kolom milik desa tersebut.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL | Desa pemilik jenis surat |
| code | VARCHAR(20) | NOT NULL, `UNIQUE(village_id, code)` | Seed: A01–A11 (surat keterangan desa, `LetterTypeSeeder`; A11 Ahli Waris berkategori Layanan Kependudukan untuk Kasi Pemerintahan), F01–F10 (Layanan Kependudukan, `ServiceLetterTypeSeeder`) |
| name | VARCHAR(255) | NOT NULL | |
| description | TEXT | NULL | |
| category | VARCHAR(20) | NOT NULL, DEFAULT `persuratan` | `persuratan` (Persuratan Desa) \| `pelayanan` (Layanan Kependudukan); pengelompokan pilihan jenis surat, diset seeder |
| template | TEXT | NULL | HTML ber-placeholder; NULL = Draft |
| documents | JSON | NULL | Dokumen yang terbit bersama dokumen utama: `[{key, title, template, when?, orientation?}]` (`orientation: landscape` untuk formulir lebar, mis. F-1.01). `when` = syarat jawaban form (`{field, equals}` / `{field, in}` / `{field, not_in}` / `{field, filled}`, atau gabungan `{any: [...]}` / `{all: [...]}`); dibekukan di snapshot saat final approve |
| paper_size | VARCHAR(10) | NOT NULL, DEFAULT `a4` | Ukuran kertas dokumen utama: `a4` \| `f4` (215 x 330 mm; seed A12). Dokumen di `documents`/`handwritten_forms` memakai `paper` sendiri |
| handwritten_forms | JSON | NULL | Formulir isi tangan yang diunduh pemohon sebelum mengajukan: `[{key, title, description?, template, paper?}]`. Placeholder yang terisi hanya identitas pemohon (`applicant_*`, termasuk `applicant_religion`) dan desa (`village_*`); sisanya titik-titik. Seed: A12 `daftar` (Surat Pernyataan Ijin Lingkungan 2 lembar) dan `pernyataan` (bermaterai) |
| requirement_info | TEXT | NULL | Informasi persyaratan ("Siapkan: ..."; seed: A01 foto usaha dan A12 formulir isi tangan, selain itu NULL) |
| carry_documents | JSON | NULL | Layanan Kependudukan: `{forms: [...], attachments: [...]}` = formulir yang terbit dari pengajuan dan dokumen lain yang dibawa ke Disdukcapil (F-1.07 + KTP-el pemberi/penerima kuasa ditambahkan otomatis); tampil di bawah deskripsi saat jenis surat dipilih |
| assigned_role | ENUM | NULL | `kasi_pemerintahan` \| `kaur_tu_umum`; NULL = keduanya. Menentukan akses surat selesai & Terapkan |
| flow_id | BIGINT | FK → approval_flows.id, NOT NULL | |
| validity_days | UNSIGNED INT | NULL | NULL = tidak expire |
| is_active | BOOLEAN | NOT NULL | Tanpa default di migration |
| produces_letter | BOOLEAN | DEFAULT true | Penanda menerbitkan surat; belum dipakai logika backend |
| issues_letter_number | BOOLEAN | DEFAULT true | false = tidak diberi `letter_number` saat final approve (formulir Layanan Kependudukan) |
| signed_by_village_head | BOOLEAN | DEFAULT true | false = tanpa pengesahan Kepala Desa (formulir Layanan Kependudukan); snapshot tanpa penanda tangan pengesah dan render tidak butuh Kepala Desa aktif. Snapshot menyimpan `service_signatures` (TTD pemohon, Kepala Desa, Kasi Pemerintahan, Ketua RT/RW wilayah) untuk ditempel di formulir final |
| requires_result_upload | BOOLEAN | DEFAULT false | true = setelah terbit, pemohon mengunggah hasil dari instansi luar untuk diverifikasi (`letter_results`); Terapkan baru setelah diterima |
| data_instructions | TEXT | NULL | Petunjuk bagi Kasi/Kaur untuk `data_action = manual` |
| data_options | JSON | NULL | Opsi aksi data: `family` (`create_citizen`: `join` {when, no_kk_field} = masuk KK yang ada, `create` {when} = KK baru) `subjects` (`update_citizens`: {isian NIK: label}), `new_head` (isian family_member yang menjadi kepala keluarga baru KK lama; satu nama atau daftar), `member_details` (nama isian repeater data tambahan anggota F-1.01, disimpan ke data warga setelah aksi utama), `adopt` (`adopt_child` F10: {nik, role} = isian NIK anak angkat dan SHDK-nya), dan `restructure` (`restructure_family` F09: nama isian jenis perubahan, KK baru (+ `married` {field, equals, certificate, date}: alasan keluarga baru, kepala keluarga dan suami/istri menjadi Kawin dengan No. buku nikah & tanggal perkawinan), ganti kepala, numpang) |
| result_upload_hint | TEXT | NULL | Berkas yang diminta, mis. "KK terbaru dari Disdukcapil" |
| data_action | VARCHAR(30) | DEFAULT 'none' | `none` \| `update_citizen` \| `create_citizen` \| `deactivate_members` (nonaktifkan anggota KK pilihan pemohon di isian family_members = `data_subject_field`) \| `update_members` (ubah kolom tiap anggota KK per baris repeater `data_subject_field`) \| `adopt_child` (F10: anak angkat warga desa dipindah ke KK pemohon, kepala KK asal diberi tahu; anak yang belum terdata dibuat seperti `create_citizen`) \| `manual` (Kasi/Kaur mengubah data sendiri lalu Tandai selesai) (enum aplikasi `LetterDataAction`) |
| form_fields | JSON | NULL | Daftar isian `{name, label, type, required, placeholder?, options?, accept?, visible_when?, fields?, min?, max?, item_label?}` (`visible_when` = syarat tampil dari jawaban isian lain, bentuk sama dengan `documents.when`; isian tersembunyi tidak wajib dan nilainya dibuang). `repeater` = baris berulang dengan sub-isian `fields` (payload: array baris); `family_members` = anggota KK pemohon yang dicentang, disimpan di payload sebagai baris siap cetak; type: text, textarea, date, time (HH:MM), number, nik, select, file, occupation (id katalog `occupations` atau `lainnya` + `<name>_lainnya`; disimpan sebagai nama pekerjaan siap cetak), village_area (id RT desa ini lewat pilihan Dusun -> RW -> RT; ditambah `<name>_dusun`, `<name>_rw`, `<name>_rt` siap cetak), family_member (satu anggota KK pemohon; ditambah `<name>_nama`, `_nik`, `_tempat_lahir`, `_tanggal_lahir`, `_pekerjaan`, `_alamat`, dst.), family_roster (disusun sistem: susunan KK tanpa anggota `exclude`, kepala keluarga `head`; `<name>_<n>_<kolom>`). NULL = isian bebas (teks); array = hanya isian terdaftar |
| data_fields | JSON | NULL | Kolom `citizens` yang boleh diubah lewat Terapkan: `{column, label, source?, value?, value_label?}` |
| data_subject_field | VARCHAR(100) | NULL | Nama isian NIK subjek bila yang diubah bukan pemohon (seed A07: `nik_almarhum`) |
| supporting_template | TEXT | NULL | Template dokumen pendukung; belum dipakai jenis surat seed |
| classification_code | VARCHAR(10) | DEFAULT '470' | Kode klasifikasi pada nomor surat (seed A03: `510`) |
| created_at, updated_at | TIMESTAMP | NULL | |

- Kolom `category_id` dan `verification_type` **sudah di-drop**.
- Status: `template=NULL` = Draft; ber-template + `is_active=true` = Aktif; ber-template + `is_active=false` = Dinonaktifkan.
- Lookup dan perubahan dibatasi ke `village_id` akun login; milik desa lain → 404. `village_id` tidak ditampilkan resource.
- Perubahan jenis surat menggugurkan cache halaman publik desa.

### 2.4. Surat & Approval

**Tabel: letters**

Tabel utama sistem. Kolom `applicant_nik` dienkripsi AES-256. Surat tertaut ke pemohon lewat `citizen_id`, jadi tidak ada index NIK pemohon (kolom `applicant_nik_hash` dihapus).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | UUID | PK | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL | |
| letter_type_id | BIGINT | FK → letter_types.id, NOT NULL | |
| submitted_by | UUID | FK → users.id, NOT NULL | User yang mengajukan; dapat berperan sebagai warga atau pejabat |
| on_behalf_of | UUID | FK → citizens.id, NULL | Selalu NULL di MVP; dipersiapkan untuk future use case petugas input atas nama warga lain |
| citizen_id | UUID | FK → citizens.id, NULL | Diisi dari `auth()->user()->citizen_id` saat user submit untuk dirinya |
| rt_id | BIGINT | FK → rts.id, NULL, ON DELETE SET NULL | RT pemohon saat mengajukan (diisi otomatis dari `citizens.rt_id`); dasar scope & approver RT |
| rw_id | BIGINT | FK → rws.id, NULL, ON DELETE SET NULL | RW pemohon saat mengajukan (`rts.rw_id`); dasar scope RW |
| hamlet_id | BIGINT | FK → hamlets.id, NULL, ON DELETE SET NULL | Dusun pemohon saat mengajukan (`citizens.hamlet_id`); dasar scope Kadus |
| letter_number | VARCHAR(50) | UNIQUE, NULL | Diisi otomatis saat `status = 'approved'` (step `is_final=true`), kecuali jenis surat `issues_letter_number = false` (tetap NULL) |
| applicant_name | VARCHAR(100) | NOT NULL | |
| applicant_nik | TEXT | NOT NULL | AES-256 encrypted |
| applicant_address | TEXT | NULL | AES-256 encrypted |
| purpose | TEXT | NULL | Kolom legacy; pengajuan baru selalu NULL (keperluan menjadi isian `payload` bila dibutuhkan) |
| payload | JSON | NULL | Isian form sesuai `letter_types.form_fields` |
| notes | TEXT | NULL | Kolom legacy; pengajuan baru selalu NULL |
| is_overdue | BOOLEAN | DEFAULT false | Saat daftar dimuat, true bila deadline approval pending pada step aktif terlewati; surat terminal dan step sebelumnya tidak dihitung |
| expires_at | TIMESTAMP | NULL | Dicap saat `status = 'approved'`: tanggal persetujuan + `validity_days`, dibulatkan ke **akhir hari (23:59:59 WIB)** agar sama dengan tulisan "Berlaku sampai <tanggal>". NULL = tidak expire |
| expiry_notified_days | UNSIGNED SMALLINT | NULL | Titik pengingat masa berlaku terakhir yang sudah diproses: 30/14/7/3/1, atau 0 untuk hari H. NULL = belum ada. Diisi `letters:send-expiry-reminders` tanpa menyentuh `updated_at`; tidak ada di `$fillable` |
| status | ENUM | NOT NULL, DEFAULT 'pending' | `pending` \| `in_progress` \| `approved` \| `rejected` |
| flow_id | BIGINT | FK → approval_flows.id, NOT NULL | **Snapshot** dari `letter_types.flow_id` saat submit, dikunci |
| current_step_order | INT | NOT NULL, DEFAULT 1 | Step aktif, dicocokkan ke `flow_steps`; **0 = menunggu tanda tangan pihak terkait** |
| rejected_at_step | INT | NULL | Step tempat surat direject, untuk histori/laporan |
| submitted_at | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP | |
| processed_at | TIMESTAMP | NULL | Waktu terakhir diproses (approver manapun di step manapun) |
| snapshot | JSON | NULL | Konteks render yang dibekukan saat final approve: `captured_at`, `template`, `documents`, `paper_size`, `supporting_template`, `submitted_at`, `issued_at`, `form_fields`, `applicant{gender, birth_place_date, resident_phrase, occupation, marital_status, religion, citizenship, area{rt, rw, dusun, rt_head, rw_head}, family_number, email, family_members}` (`area` = wilayah pemohon saat pengajuan dan nama Ketua RT/RW aktifnya, mis. Pengantar SKCK), `village{name, code, address, phone, district, regency, province, postal_code, area_code, email, kasi_pemerintahan_name}`, `service_officials{kepala_desa, areas}` (nama/NIK pejabat formulir Layanan Kependudukan), `signer{official_id, village_id, name}`; tanpa gambar TTD/stempel |
| signed_by_official_id | BIGINT | FK → officials.id, NULL, ON DELETE SET NULL | Kepala Desa yang namanya dibekukan (juga bila Sekdes yang menyetujui); TTD dibubuhkan basah |
| fulfilled_at | TIMESTAMP | NULL | Waktu perubahan data kependudukan diterapkan |
| fulfilled_by | UUID | FK → users.id, NULL, ON DELETE SET NULL | Aktor Terapkan |
| fulfillment | JSON | NULL | Hasil Terapkan `{action, citizen_id, changes{kolom:{old,new}}}`; NIK disamarkan |
| created_at, updated_at | TIMESTAMP | NULL | |

> FK `signed_by_official_id` dan `fulfilled_by` hanya dipasang pada driver selain SQLite (test).

**Semantik `letters.status`:**
- `pending`: surat baru tersimpan dan belum ada keputusan approver, termasuk saat menunggu tanda tangan (`current_step_order = 0`), saat ditahan karena RT kosong, atau ketika tahap awal dilewati karena pemohon sendiri satu-satunya approver eligible
- `in_progress`: minimal 1 step approve, belum sampai step `is_final=true`
- `approved`: step `is_final=true` sudah di-approve → trigger `letter_number` + `expires_at`
- `rejected`: TERMINAL — ada satu step yang reject, `rejected_at_step` dicatat

**Kedaluwarsa surat.** Status tidak berubah saat surat kedaluwarsa; tetap `approved`. Kedaluwarsa dihitung saat dibaca (`Letter::isExpired()`: `now() > expires_at`), dan hanya pemohon yang diblokir mengunduh. Pengingat ke pemohon (H-30, H-14, H-7, H-3, H-1, dan hari H = sehari setelah tanggal `expires_at`) dikirim scheduler; jejaknya di `expiry_notified_days`, riwayat lengkapnya di `notifications` (`context.reminder_days`, `context.days_left`). Titik H-n yang aktif diatur di `letter_expiry_reminder_settings`.

**Tabel: letter_number_counters**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, auto increment | Kunci internal |
| village_id | UUID | FK → villages.id | Desa penerbit |
| letter_type_id | BIGINT | FK → letter_types.id, NULL | Hanya terisi pada baris lama (format nomor per jenis surat); baris baru NULL |
| classification_code | VARCHAR(10) | NULL | Kode klasifikasi (baris baru) |
| year | SMALLINT | NOT NULL | Tahun urutan nomor |
| last_number | UNSIGNED INT | DEFAULT 0 | Nilai sequence terakhir |
| created_at, updated_at | TIMESTAMP | NULL | |

Unique `uq_letter_counters_classification (village_id, classification_code, year)`; unique lama `(village_id, letter_type_id, year)` sudah di-drop. Format nomor: `{classification_code}/{NNN}/Des/{bulan Romawi}/{tahun}`, mis. `470/001/Des/X/2026`.

**Query Pattern Generik** (menggantikan query hardcode per role):

```sql
SELECT l.* FROM letters l
JOIN flow_steps fs ON fs.flow_id = l.flow_id AND fs.step_order = l.current_step_order
WHERE fs.approver_position = ? AND l.status IN ('pending','in_progress')
```

Untuk RT (berbasis wilayah), filter tambahan `letters.rt_id` (wilayah pemohon saat mengajukan, bukan alamat warga sekarang, sehingga riwayat tetap di RT/RW/dusun lama walau pemohon pindah, mis. pisah KK). Tahap final berbasis posisi hanya untuk Kades/Sekdes. Kasi/Kaur tidak menjalankan keputusan flow.

**Catatan `on_behalf_of` vs `citizen_id`:**
- `citizen_id`: referensi citizen pemohon yang diambil dari akun login, baik akun warga maupun pejabat
- `on_behalf_of`: kolom tetap ada namun selalu NULL di MVP
- Pada MVP self-service, `submitted_by` + `citizen_id` sudah cukup mendeskripsikan pemohon

**Tabel: letter_approvals**

Record keputusan approval per surat per tahap. Satu surat dapat memiliki beberapa record approval sesuai jumlah step di flow-nya. Relasi one-to-many (`letters → letter_approvals`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| letter_id | UUID | FK → letters.id, NOT NULL | |
| approved_by | UUID | FK → users.id, NULL | NULL pada placeholder pending; diisi user yang memutuskan |
| approval_level | ENUM | NOT NULL | ENUM kompatibilitas 5 nilai; flow baru memakai step RT/Kepala Desa. Aktor Sekdes tercatat sebagai `sekretaris_desa` bila ia memutuskan step `kepala_desa` |
| action | ENUM | NULL | `approved` \| `rejected`; NULL selama placeholder menunggu keputusan |
| flow_step_id | BIGINT | FK → flow_steps.id, NULL | Referensi step spesifik yang dieksekusi, untuk audit trail granular |
| notes | TEXT | NULL | Wajib jika `rejected` |
| deadline_at | TIMESTAMP | NULL | Dihitung dari `approval_settings.deadline_hours` |
| reminded_at | TIMESTAMP | NULL | Waktu pengingat dikirim (`approvals:send-reminders`); sekali per approval |
| created_at | TIMESTAMP | NULL | |
| updated_at | TIMESTAMP | NULL | |

**Tabel: letter_status_logs**

Audit trail lengkap setiap perubahan status surat. Tidak dapat dihapus atau diubah.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| letter_id | UUID | FK → letters.id, NOT NULL | |
| actor_id | UUID | FK → users.id, NOT NULL | |
| old_status | ENUM | NULL | `pending` \| `in_progress` \| `approved` \| `rejected`. NULL untuk log pertama |
| new_status | ENUM | NOT NULL | Sama nilai seperti `old_status` |
| reason | TEXT | NULL | Catatan keputusan approver, atau alasan sistem: `Permohonan surat dibuat`, `Menunggu tanda tangan pihak terkait`, `Surat ditahan: tahap RT belum memiliki pejabat aktif`, `Tahap RT dilewati: pemohon adalah pejabat pada tahap tersebut`, `Perubahan data kependudukan diterapkan` |
| ip_address | VARCHAR(45) | NULL | Diisi otomatis dari `request()->ip()` oleh hook model saat create |
| user_agent | TEXT | NULL | Diisi otomatis dari user agent request |
| created_at, updated_at | TIMESTAMP | NULL | |

**Tabel: letter_attachments**

Berkas surat di disk privat `private_uploads` (`letter-attachments/{village_id}/{letter_id}/`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK | |
| letter_id | UUID | FK → letters.id, ON DELETE CASCADE | |
| kind | VARCHAR(30) | DEFAULT 'attachment' | `field` (isian bertipe file), `result` (hasil dari instansi luar), `attachment` (lampiran umum) |
| letter_result_id | BIGINT | FK → letter_results.id, NULL, ON DELETE CASCADE | Unggahan hasil pemilik berkas (`kind = result`) |
| field | VARCHAR(100) | NULL | Nama isian atau `slot_key` |
| original_name | VARCHAR(255) | NOT NULL | |
| path | VARCHAR(255) | NOT NULL | |
| mime_type | VARCHAR(100) | NOT NULL | |
| size | UNSIGNED INT | NOT NULL | Byte |
| uploaded_by | UUID | FK → users.id, NULL, ON DELETE SET NULL | |
| created_at, updated_at | TIMESTAMP | NULL | |

Index `idx_attachments_letter_kind (letter_id, kind)`.

**Tabel: letter_results**

Unggahan hasil dari instansi luar (mis. KK baru dari Disdukcapil) untuk jenis surat `requires_result_upload = true`, setelah surat approved. Satu baris per unggahan; yang ditolak tetap sebagai riwayat. Berkasnya di `letter_attachments` (`kind = result`).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK | |
| letter_id | UUID | FK → letters.id, ON DELETE CASCADE | |
| status | VARCHAR(20) | DEFAULT 'submitted' | `submitted` (menunggu verifikasi) \| `accepted` \| `rejected` |
| submitted_by | UUID | FK → users.id, NULL, ON DELETE SET NULL | Pemohon |
| reviewed_by | UUID | FK → users.id, NULL, ON DELETE SET NULL | Kasi/Kaur/Staf SIDUTama |
| reviewed_at | TIMESTAMP | NULL | |
| review_notes | TEXT | NULL | Wajib bila ditolak |
| created_at, updated_at | TIMESTAMP | NULL | |

Index `idx_letter_results_letter (letter_id, id)`. Tahap surat diturunkan dari unggahan terakhir (`Letter::resultStage()`): tidak ada / `rejected` → `awaiting_upload`, `submitted` → `under_review`, `accepted` → `accepted`.

**Tabel: letter_signatures**

Satu baris per percobaan mencatat saksi/persetujuan pada surat (tidak ada TTD digital); baris terbaru per `(letter_id, slot_key)` adalah keadaan slot.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK | |
| letter_id | UUID | FK → letters.id, ON DELETE CASCADE | |
| slot_key | VARCHAR(50) | NOT NULL | Nama isian NIK ber-`witness` di `form_fields` |
| slot_label | VARCHAR(100) | NOT NULL | |
| signer_type | VARCHAR(20) | NOT NULL | `witness` (saksi/persetujuan isian form) |
| method | VARCHAR(20) | NOT NULL | `consent` (warga ber-akun) \| `rt_check` (tanpa akun, diverifikasi RT) \| `manual` (di luar data penduduk) |
| status | VARCHAR(20) | DEFAULT 'pending' | `pending` \| `signed` \| `rejected` \| `expired` \| `cancelled` |
| requested_by | UUID | FK → users.id, ON DELETE CASCADE | Pemohon |
| target_nik | TEXT | NULL | NIK saksi, AES-256 encrypted; sumber untuk menghitung ulang `target_nik_hash` saat kunci diganti. NULL hanya pada saksi manual lama yang sudah diganti dan tidak terpulihkan |
| target_nik_hash | VARCHAR(64) | NULL | Blind index NIK saksi, kunci yang sama dengan `citizens.nik_hash` (`nik:full`) sehingga permintaan cocok dengan akun saksi tanpa dekripsi |
| signer_user_id | UUID | FK → users.id, NULL, ON DELETE SET NULL | |
| signer_name | VARCHAR(100) | NULL | |
| expires_at | TIMESTAMP | NULL | Batas permintaan (`LETTER_SIGNATURE_REQUEST_TTL_DAYS`, default 3 hari) |
| responded_at | TIMESTAMP | NULL | |
| response_notes | TEXT | NULL | Catatan penolakan |
| created_at, updated_at | TIMESTAMP | NULL | |

Index: `idx_letter_signatures_slot (letter_id, slot_key)`, `idx_letter_signatures_target (target_nik_hash, status)`, `idx_letter_signatures_pair (requested_by, target_nik_hash, status)` (pembatasan penolakan berulang).

**Tabel: signature_blocks**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK | |
| user_id | UUID | FK → users.id, ON DELETE CASCADE | Pemilik NIK yang memblokir |
| blocked_user_id | UUID | FK → users.id, ON DELETE CASCADE | Pemohon yang diblokir |
| created_at, updated_at | TIMESTAMP | NULL | |

Unique `uq_signature_blocks_pair (user_id, blocked_user_id)`.

**Tabel: citizen_businesses**

Data usaha warga, dicatat sekali saat Surat Keterangan Usaha (A01) final approve dari isian form SKU, dan tidak diubah sesudahnya. Kalau pencatatan gagal, final approve ikut batal (satu transaksi). Status berlaku/kedaluwarsa dihitung dari `letters.expires_at`. `id` menjadi `business_ref` di API integrasi Cimart.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | UUID | PK | `business_ref` untuk Cimart |
| village_id | UUID | FK → villages.id, ON DELETE CASCADE | |
| citizen_id | UUID | FK → citizens.id, NULL, ON DELETE SET NULL | Tidak unik: satu warga boleh punya beberapa usaha |
| letter_id | UUID | FK → letters.id, UNIQUE, ON DELETE CASCADE | Satu SKU satu usaha |
| business_name | VARCHAR(255) | NOT NULL | Isian `nama_usaha` |
| business_activity | VARCHAR(255) | NOT NULL | Isian `kegiatan_usaha` (tercetak di SKU) |
| category | VARCHAR(30) | NOT NULL | `kelontong` \| `kuliner` \| `non_kuliner` (`BusinessCategory`) |
| email | TEXT | NOT NULL, terenkripsi | Isian `email_usaha` |
| phone | TEXT | NOT NULL, terenkripsi | Isian `telepon_usaha`, dinormalisasi ke `08...` |
| address | TEXT | NOT NULL | Isian `alamat_usaha` |
| cimart_status | VARCHAR(20) | NULL | NULL (tidak mendaftar) \| `pending` \| `accepted` \| `rejected` \| `cancelled` |
| cimart_requested_at | TIMESTAMP | NULL | Waktu mendaftar; diperbarui saat daftar ulang |
| cimart_decided_at | TIMESTAMP | NULL | Waktu Cimart melaporkan hasil |
| cimart_note | TEXT | NULL | Alasan penolakan dari Cimart (tampil ke warga) |
| cimart_cancelled_at | TIMESTAMP | NULL | Waktu warga membatalkan pendaftaran |
| created_at, updated_at | TIMESTAMP | NULL | |

Index: `idx_citizen_businesses_village_category (village_id, category)`, `idx_citizen_businesses_cimart_queue (cimart_status, cimart_requested_at)` (antrean Cimart).

**Tabel: migrant_workers**

Data Calon Pekerja Migran Indonesia (CPMI), dicatat otomatis saat pengajuan Pendataan CPMI (F11) final approve oleh Kepala Desa/Sekdes, di transaksi yang sama (bila gagal, final approve ikut batal). **Satu baris per keberangkatan**: pengajuan berikutnya menambah baris baru, tidak menimpa, sehingga riwayat penempatan warga utuh. Identitas tidak disalin (dibaca dari `citizens`); 10 dokumen wajib tetap berupa `letter_attachments` (kind `field`) milik pengajuannya (`letter_id`). Data penduduk inti tidak diubah oleh CPMI.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | UUID | PK | |
| village_id | UUID | FK → villages.id, ON DELETE CASCADE | |
| citizen_id | UUID | FK → citizens.id, NULL, ON DELETE SET NULL | Tidak unik: satu warga boleh beberapa keberangkatan |
| letter_id | UUID | FK → letters.id, UNIQUE, ON DELETE CASCADE | Satu pengajuan F11 satu baris |
| height_cm, weight_kg | SMALLINT UNSIGNED | NULL | Isian `tinggi_badan`, `berat_badan` |
| phone | TEXT | NULL, terenkripsi | Isian `telepon`, dinormalisasi ke `08...` |
| email | TEXT | NULL, terenkripsi | Isian `email` (awal dari email akun) |
| education_level | VARCHAR(30) | NULL | Isian `pendidikan_terakhir` (kunci `LAST_EDUCATION`) |
| school_name, major | VARCHAR(255) | NULL | Isian `nama_sekolah`, `jurusan` |
| graduation_year | SMALLINT UNSIGNED | NULL | Isian `tahun_lulus` |
| certificates | JSON | NULL | Repeater `sertifikat`: `nama_sertifikat`, `penerbit`, `tahun` |
| work_history | TEXT | NULL, terenkripsi (array) | Repeater `pengalaman_kerja`: `perusahaan`, `jabatan`, `mulai`, `selesai`, `deskripsi` |
| guardian_relation | VARCHAR(30) | NULL | Di luar KK (dipilih): `suami` \| `istri` \| `ayah` \| `ibu` \| `saudara` \| `wali`. Dari KK (diturunkan `GuardianRelation` dari SHDK pemohon dan anggota): juga `anak` \| `mertua` \| `menantu` \| `cucu` \| `kakek_nenek` \| `famili_lain` |
| guardian_name | VARCHAR(255) | NULL | Diketik, atau nama anggota KK yang dipilih (`penanggung_jawab_anggota`) |
| guardian_address | TEXT | NULL, terenkripsi | Diketik, atau alamat + RT/RW/Dusun anggota KK yang dipilih |
| guardian_phone | TEXT | NULL, terenkripsi | Isian `penanggung_jawab_telepon` (selalu diketik) |
| guardian_email | TEXT | NULL, terenkripsi | Isian `penanggung_jawab_email` (opsional, selalu diketik) |
| destination_country | VARCHAR(100) | NOT NULL | Isian `negara_tujuan`, atau `negara_tujuan_lainnya` bila "Lainnya" |
| employer_name | VARCHAR(255) | NULL | Isian `nama_pemberi_kerja` |
| employer_address, employer_contact | TEXT | NULL, terenkripsi | Isian `alamat_pemberi_kerja`, `kontak_pemberi_kerja` |
| agency_name | VARCHAR(255) | NULL | P3MI/sponsor; NULL = tanpa agensi |
| agency_contact | VARCHAR(50) | NULL | Isian `kontak_p3mi` (wajib bila P3MI diisi) |
| position | VARCHAR(255) | NULL | Isian `jabatan_kerja` |
| salary_facilities | TEXT | NULL, terenkripsi | Isian `gaji_fasilitas` |
| contract_start, contract_end | DATE | NULL | Isian `kontrak_mulai`, `kontrak_selesai` (selesai sesudah mulai) |
| created_at, updated_at | TIMESTAMP | NULL | |

Index: `idx_migrant_workers_village_country (village_id, destination_country)`, `idx_migrant_workers_village_contract_end (village_id, contract_end)`. Status kontrak (`akan_berangkat`/`aktif`/`berakhir`) dihitung dari tanggal kontrak, tidak disimpan.

**Tabel: integration_clients**

Aplikasi pihak ketiga yang memanggil `/api/integrations/v1` dengan bearer token miliknya sendiri, bukan milik user SID. Token disimpan di `personal_access_tokens` (hanya hash SHA-256) dengan `tokenable_type = App\Models\IntegrationClient`, sehingga guard `sanctum` (route internal, provider `users`) menolaknya dan guard `integration` hanya menerimanya. Dibuat dan diubah hak aksesnya hanya lewat artisan `integration:*`; Staf SIDUTama mengelola status dan token dari menu Integrasi.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | UUID | PK | Wajib UUID karena `personal_access_tokens.tokenable` memakai `uuidMorphs` |
| village_id | UUID | FK → villages.id, ON DELETE CASCADE | Data yang boleh diakses client dibatasi ke desa ini |
| slug | VARCHAR(50) | UNIQUE, NOT NULL | Kunci command artisan, mis. `cimart` |
| name | VARCHAR(100) | NOT NULL | Nama aplikasi, mis. Cimart |
| abilities | JSON | NOT NULL | Ability yang diberikan ke setiap token baru (`IntegrationAbility`), mis. `seller-applications:read` |
| is_active | BOOLEAN | DEFAULT true | `false`: semua request ditolak `403 integration_disabled` tanpa mencabut token |
| created_at, updated_at | TIMESTAMP | NULL | |

**Tabel: disaster_alerts**

Peringatan bencana yang dikirim SIGAP lewat `PUT /api/integrations/v1/alerts/{external_id}`, terpisah dari `announcements` (satu pengumuman staf per desa). SID tidak mengubah isinya; Staf SIDUTama hanya bisa menurunkan dan menampilkan lagi. Tampil selama `ended_at` dan `dismissed_at` kosong dan `expires_at` belum lewat. Dihapus `disaster-alerts:prune` (harian) setelah 30 hari sejak berakhir atau kedaluwarsa.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | UUID | PK | |
| village_id | UUID | FK → villages.id, ON DELETE CASCADE | Dari `integration_clients.village_id` pengirim |
| integration_client_id | UUID | FK → integration_clients.id, ON DELETE CASCADE | Sumber peringatan |
| external_id | VARCHAR(100) | NOT NULL | ID dari SIGAP, pola `[A-Za-z0-9._:-]` |
| type | VARCHAR(30) | NOT NULL | `gempa` \| `tsunami` (`DisasterAlertType`) |
| level | VARCHAR(20) | NOT NULL | `waspada` \| `siaga` \| `awas` (`DisasterAlertLevel`) |
| level_rank | UNSIGNED TINYINT | NOT NULL | 1–3 (waspada–awas), untuk urutan tampil |
| title | VARCHAR(150) | NOT NULL | |
| message | TEXT | NULL | |
| magnitude | DECIMAL(3,1) | NULL | |
| depth_km | DECIMAL(6,1) | NULL | |
| location | VARCHAR(150) | NULL | |
| link_url | VARCHAR(500) | NULL | Hanya https dari domain di `SIGAP_LINK_HOSTS` |
| occurred_at | TIMESTAMP | NOT NULL | Waktu kejadian |
| sent_at | TIMESTAMP | NOT NULL | `sent_at` versi terakhir yang diterapkan; pembaruan yang tidak lebih baru diabaikan |
| expires_at | TIMESTAMP | NOT NULL | Sudah memakai default (6 jam) dan batas maksimal (3 hari sejak pertama diterima) |
| ended_at | TIMESTAMP | NULL | Diakhiri SIGAP; final |
| dismissed_at | TIMESTAMP | NULL | Diturunkan Staf SIDUTama |
| dismissed_by | UUID | FK → users.id, NULL, ON DELETE SET NULL | |
| dismiss_reason | TEXT | NULL | Wajib saat menurunkan |
| notified_level_rank | UNSIGNED TINYINT | NULL | Level tertinggi yang sudah dikirim sebagai notifikasi; mencegah kiriman dobel. Diisi level saat diturunkan bila belum pernah dinotifikasi |
| notified_magnitude | DECIMAL(3,1) | NULL | Patokan gempa susulan: magnitudo saat notifikasi terakhir (atau magnitudo pertama yang datang sesudahnya). Notifikasi ulang bila `magnitude` ≥ patokan + `disaster_alerts.magnitude_renotify_delta` (1,0) |
| created_at, updated_at | TIMESTAMP | NULL | `created_at` = waktu pertama diterima (`received_at` di API) |

Constraint: `UNIQUE(integration_client_id, external_id)` (`uq_disaster_alerts_client_external`). Index: `idx_disaster_alerts_village_expires (village_id, expires_at)`.

**Tabel: approval_settings**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL | |
| approval_level | ENUM | NOT NULL | `rt` \| `kepala_desa` \| `sekretaris_desa` \| `kasi_pemerintahan` \| `kaur_tu_umum` |
| deadline_hours | UNSIGNED INT | NOT NULL, DEFAULT 24 | Berapa jam pejabat punya waktu untuk action |
| reminder_hours | UNSIGNED INT | NOT NULL, DEFAULT 12 | Jam sebelum `deadline_at` saat pengingat dikirim ke approver (0 = tepat saat deadline) |
| is_active | BOOLEAN | DEFAULT true | |
| created_at, updated_at | TIMESTAMP | NULL | |

Constraint: `UNIQUE(village_id, approval_level)`

> ENUM kolom tetap berisi lima nilai untuk kompatibilitas skema. Service/repository dan seeder hanya memakai tahap aktif (`rt`, `kepala_desa`). Nilai `sekretaris_desa`/Kasi/Kaur tetap di enum DB, tetapi tidak ditampilkan, di-seed, atau dapat diubah lewat endpoint settings.

**Tabel: letter_expiry_reminder_settings**

Titik pengingat masa berlaku surat untuk pemohon, satu baris per titik per desa. Berlaku untuk semua jenis surat. Hari H tidak punya baris karena selalu dikirim.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL, ON DELETE CASCADE | |
| days_before | UNSIGNED SMALLINT | NOT NULL | Titik tetap: 30, 14, 7, 3, 1 (H-1 = hari terakhir masa berlaku) |
| is_active | BOOLEAN | DEFAULT true | Satu-satunya kolom yang bisa diubah lewat API (Staf SIDUTama) |
| activated_at | TIMESTAMP | NULL | Diisi setiap kali titik berubah dari nonaktif ke aktif. Jatuh tempo sebelum waktu ini tidak dikirim, agar menyalakan titik tidak memicu pengingat serentak |
| created_at, updated_at | TIMESTAMP | NULL | |

Constraint: `UNIQUE(village_id, days_before)` (`uq_letter_expiry_reminder_settings_village_days`). Seeder `LetterExpiryReminderSettingSeeder` mengisi kelima titik dalam keadaan aktif; menjalankannya ulang tidak mengubah baris yang sudah ada.

Jam kirim tidak disimpan di tabel ini, tetapi di `villages.expiry_reminder_send_at` (satu nilai per desa, default 09:00). Masa tenggang hari H (`expired_notice_grace_days`, default 3) ada di `config/letters.php` blok `expiry_reminder`.

### 2.5. Organisasi Non-Struktural, Notifikasi, Konten Publik

**Tabel: village_org_positions**

Slot jabatan tetap per organisasi non-struktural: setiap organisasi punya tepat tiga baris (Ketua, Wakil Ketua, Anggota), dibuat otomatis oleh `VillageOrgPositionRepository::ensureSlots()` (saat daftar dibuka atau lewat `VillageOrgPositionSeeder`) dan tidak dapat dibuat/diubah/dihapus lewat API.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL | |
| org_type | ENUM | NOT NULL | `bpd` \| `bumdes` \| `lpm` \| `karang_taruna` \| `pkk`. UI mengelola `bpd`, `lpm`, `karang_taruna`, `pkk` |
| slot | ENUM | NOT NULL | `ketua` \| `wakil_ketua` \| `anggota` |
| position_label | VARCHAR(100) | NOT NULL | Diisi dari slot: Ketua / Wakil Ketua / Anggota |
| is_single_occupant | BOOLEAN | DEFAULT true | true untuk `ketua` dan `wakil_ketua` (rotasi), false untuk `anggota` |
| sort_order | INT | DEFAULT 0 | 0, 1, 2 sesuai slot |
| is_active | BOOLEAN | DEFAULT true | false = rotasi dimatikan untuk slot tsb |
| created_at, updated_at | TIMESTAMP | NULL | |

Index: `UNIQUE (village_id, org_type, slot)`.

**Tabel: village_org_members**

History pemegang jabatan organisasi non-struktural.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| position_id | BIGINT | FK → village_org_positions.id, NOT NULL | |
| member_name | VARCHAR(150) | NOT NULL | |
| photo_img | VARCHAR(255) | NULL | Path foto di disk public (`org-member-photos/{village_id}/...`), diatur lewat endpoint foto anggota. Promosi/turun jabatan menyalin path ke baris baru, sehingga satu berkas dapat dipakai beberapa baris; berkas hanya dihapus bila tidak dipakai baris lain |
| phone_wa | VARCHAR(20) | NULL | |
| started_at | DATE | NOT NULL | |
| ended_at | DATE | NULL | NULL = masih aktif |
| is_active | BOOLEAN | DEFAULT true | |
| notes | TEXT | NULL | |
| created_at, updated_at | TIMESTAMP | NULL | |

**Tabel: village_regulations**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL | |
| regulation_number | VARCHAR(100) | NOT NULL | |
| title | VARCHAR(200) | NOT NULL | |
| content | TEXT | NOT NULL | |
| enacted_date | DATE | NULL | |
| created_by | UUID | FK → users.id, NOT NULL | |
| created_at, updated_at | TIMESTAMP | NULL | |

Tidak ada kolom `is_published` — semua peraturan yang disimpan langsung tampil di halaman publik.

**Tabel: announcements**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL, UNIQUE | Satu pengumuman per desa |
| title | VARCHAR(150) | NOT NULL | Tampil di bar beranda |
| body | TEXT | NULL | Isi saat "Baca selengkapnya" |
| link_url | VARCHAR(500) | NULL | `https://...` atau path internal `/...` |
| expires_at | TIMESTAMP | NOT NULL, INDEX | Batas tayang (wajib diisi lewat durasi) |
| created_by | UUID | FK → users.id, NULL ON DELETE | |
| created_at, updated_at | TIMESTAMP | NULL | |

Pengumuman yang lewat `expires_at` tidak dibaca (scope `active`) dan dihapus perintah terjadwal `announcements:prune` (tiap menit).

**Tabel: village_info_pages**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL | |
| page | VARCHAR(30) | NOT NULL | `ppid`, `kebijakan-privasi`, `aksesibilitas` |
| fields | JSON | NOT NULL | Isian khas desa; kunci per halaman di `App\Support\InfoPageFields` |
| created_at, updated_at | TIMESTAMP | NULL | |

UNIQUE (`village_id`, `page`). Teks baku halaman ada di frontend (`features/info/infoPagesContent.js`).

**Tabel: notifications**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | UUID | PK | |
| type | VARCHAR(255) | NOT NULL | Fully-qualified class name notifikasi Laravel |
| notifiable_type | VARCHAR(255) | NOT NULL | Tipe pemilik notifikasi (polymorphic, biasanya `App\Models\User`) |
| notifiable_id | UUID | NOT NULL | |
| data | TEXT | NOT NULL | Payload konten notifikasi (JSON string disimpan sebagai TEXT) |
| read_at | TIMESTAMP | NULL | NULL = belum dibaca |
| created_at, updated_at | TIMESTAMP | NULL | |

**Tabel: news**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | Primary key |
| village_id | UUID | FK → villages.id, NOT NULL | |
| author_id | UUID | FK → users.id, NOT NULL | |
| title | VARCHAR(200) | NOT NULL | |
| slug | VARCHAR(200) | UNIQUE, NOT NULL | |
| content | TEXT | NOT NULL | |
| thumbnail | VARCHAR(255) | NULL | Path di disk public |
| is_published | BOOLEAN | DEFAULT false | |
| published_at | TIMESTAMP | NULL | NULL jika masih draft |
| created_at, updated_at | TIMESTAMP | NULL | |
| deleted_at | TIMESTAMP | NULL | Soft delete |

Index `idx_news_village_published (village_id, is_published, published_at)`.

**Tabel: news_categories**

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK | |
| village_id | UUID | FK → villages.id, ON DELETE CASCADE | |
| name | VARCHAR(50) | NOT NULL | |
| slug | VARCHAR(60) | NOT NULL, `UNIQUE(village_id, slug)` | Dibuat dari nama; nama yang slug-nya bentrok ditolak |
| created_at, updated_at | TIMESTAMP | NULL | |

Seeder `NewsCategorySeeder`: Umum, Pengumuman, Infrastruktur, Pendidikan, Kesehatan, Lingkungan, Budaya, Kegiatan Warga.

**Tabel: news_category_news** (pivot)

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| news_id | BIGINT | FK → news.id, ON DELETE CASCADE | |
| news_category_id | BIGINT | FK → news_categories.id, ON DELETE RESTRICT | Kategori yang pernah dipakai (termasuk oleh berita soft-deleted) tidak dapat dihapus |

PK `(news_id, news_category_id)`. Satu berita wajib 1–2 kategori (dijaga Form Request).

---

### 2.6. Permintaan Akun Warga & Pengajuan Data Penduduk

Ketiga tabel ini berisi permintaan yang diputuskan petugas, satu baris per permintaan sekaligus riwayatnya. Pemegang keputusan `account_registrations` dan `profile_photo_requests` ditentukan saat dibaca (`AreaApprovalRouter`): RT wilayah warga, lalu RW, Kepala Dusun, atau Staf SIDUTama bila jenjang di bawahnya kosong; jenjang yang memutuskan dicatat di `decided_level`.

**Tabel: account_registrations**

Pendaftaran akun warga dari halaman Daftar (`POST /register`). Akun (`users`) dibuat nonaktif sampai disetujui.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK | |
| village_id | UUID | FK → villages.id, ON DELETE CASCADE | |
| citizen_id | UUID | FK → citizens.id, ON DELETE CASCADE | |
| user_id | UUID | FK → users.id, NULL, ON DELETE SET NULL | Akun yang diaktifkan |
| rt_id, rw_id, hamlet_id | BIGINT | FK, NULL, ON DELETE SET NULL | Wilayah warga saat mendaftar (dasar routing) |
| status | VARCHAR(20) | DEFAULT 'pending' | `pending` \| `approved` \| `rejected` |
| method | VARCHAR(20) | DEFAULT 'online' | `online` (halaman Daftar) \| `manual` (Staf SIDUTama mengaktifkan NIK yang diblokir) |
| photo_path | VARCHAR(255) | NULL | Foto wajah dari kamera di disk privat (`account-registrations/{village}/{citizen}/`); menjadi `users.photo_img` saat disetujui |
| decided_by | UUID | FK → users.id, NULL, ON DELETE SET NULL | |
| decided_level | VARCHAR(20) | NULL | `rt` \| `rw` \| `kadus` \| `staf_sid` |
| decided_at | TIMESTAMP | NULL | |
| decision_notes | TEXT | NULL | Wajib saat menolak (5–500 karakter) |
| created_at, updated_at | TIMESTAMP | NULL | |

Index: `idx_account_registrations_village_status (village_id, status)`, `idx_account_registrations_citizen_status (citizen_id, status)`, unique parsial `account_registrations_single_pending_unique (citizen_id) WHERE status = 'pending'` (satu pendaftaran menunggu per warga, juga untuk dua kiriman bersamaan). NIK dengan 3 penolakan (`MAX_REJECTIONS`) tidak dapat mendaftar online lagi.

**Tabel: profile_photo_requests**

Permintaan warga mengganti foto profil akunnya.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK | |
| village_id | UUID | FK → villages.id, ON DELETE CASCADE | |
| user_id | UUID | FK → users.id, ON DELETE CASCADE | |
| citizen_id | UUID | FK → citizens.id, NULL, ON DELETE SET NULL | |
| rt_id, rw_id, hamlet_id | BIGINT | FK, NULL, ON DELETE SET NULL | Wilayah warga saat meminta |
| status | VARCHAR(20) | DEFAULT 'pending' | `pending` \| `approved` \| `rejected` |
| photo_path | VARCHAR(255) | NULL | Foto dari kamera di disk privat; dipindah menjadi foto profil saat disetujui |
| decided_by | UUID | FK → users.id, NULL, ON DELETE SET NULL | |
| decided_level | VARCHAR(20) | NULL | Jenjang yang memutuskan |
| decided_at | TIMESTAMP | NULL | |
| decision_notes | TEXT | NULL | Wajib saat menolak |
| created_at, updated_at | TIMESTAMP | NULL | |

Index: `idx_profile_photo_requests_village_status (village_id, status)`, `idx_profile_photo_requests_user_status (user_id, status)`, unique parsial `profile_photo_requests_single_pending_unique (user_id) WHERE status = 'pending'`.

**Tabel: password_reset_requests**

Lupa kata sandi tanpa email: pengaju mengirim NIK + tanggal lahir, Staf SIDUTama desa yang sama menyetujui, lalu pengaju membuat kata sandi baru dari perangkat yang sama.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK | |
| user_id | UUID | FK → users.id, ON DELETE CASCADE | |
| claim_token_hash | VARCHAR(64) | UNIQUE | Hash token klaim; token aslinya hanya disimpan di browser pengaju |
| status | VARCHAR(20) | DEFAULT 'pending' | `pending` \| `approved` \| `rejected` \| `completed` \| `cancelled` (status efektif `expired` dihitung dari `approved_until`, tidak disimpan) |
| requester_ip | VARCHAR(45) | NULL | |
| handled_by | UUID | FK → users.id, NULL, ON DELETE SET NULL | Staf SIDUTama yang memutus |
| handled_at | TIMESTAMP | NULL | |
| response_notes | TEXT | NULL | Catatan penolakan (opsional) |
| approved_until | TIMESTAMP | NULL | Batas membuat kata sandi baru (24 jam setelah disetujui) |
| completed_at | TIMESTAMP | NULL | |
| created_at, updated_at | TIMESTAMP | NULL | |

Index: `idx_password_reset_requests_status (status, created_at)`, `idx_password_reset_requests_user (user_id, status)`. Pengajuan baru menggantikan permintaan akun itu yang masih terbuka.

**Tabel: citizen_data_submissions**

Pengajuan data penduduk dari halaman publik (`POST /api/public/citizen-data-submissions`, tanpa login) oleh warga yang belum terdata di desa. Diperiksa Staf SIDUTama atau Kasi Pemerintahan; disetujui = KK (bila No KK belum ada) dan warga dibuat di data induk. Foto dihapus saat diputuskan; barisnya beserta anggota dihapus `citizen-data-submissions:prune` (harian) setelah `sid.citizen_data_submissions.decided_retention_days` (bawaan 90 hari, env `CITIZEN_DATA_SUBMISSIONS_RETENTION_DAYS`, 0 = tidak dihapus) sejak `decided_at`. Pengajuan yang masih menunggu tidak dihapus.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK | |
| village_id | UUID | FK → villages.id, ON DELETE CASCADE | Desa dari RT yang dipilih |
| rt_id | BIGINT | FK → rts.id, ON DELETE NO ACTION | RT aktif tempat KK berdomisili |
| scope | VARCHAR(20) | NOT NULL | `person` (satu orang, masuk KK yang ada atau KK baru) \| `family` (seluruh anggota satu KK, tepat satu kepala keluarga) |
| no_kk | TEXT | NOT NULL | No KK, **terenkripsi** |
| no_kk_hash | VARCHAR(255) | NOT NULL | Blind index No KK (`no_kk:full`, sama dengan `families`) |
| family_address | TEXT | NOT NULL | Alamat KK, **terenkripsi** (migration `2026_12_05_090000`) |
| residency_type | VARCHAR(20) | DEFAULT 'lokal' | `lokal` \| `pendatang` |
| origin_region | VARCHAR(255) | NULL | Daerah asal, wajib untuk pendatang |
| phone | TEXT | NOT NULL | Nomor HP pengaju, **terenkripsi** |
| kk_photo_path, face_photo_path | VARCHAR(255) | NULL | Foto KK dan foto wajah pengaju (kamera, 1:1) di disk privat (`citizen-data-submissions/{village}/{uuid}/`); dikosongkan dan berkasnya dihapus begitu diputuskan |
| claim_token_hash | VARCHAR(64) | UNIQUE | SHA-256 token klaim; token asli hanya di browser pengaju |
| code | VARCHAR(12) | NULL, UNIQUE | Kode pendek `PD-XXXX-XXXX` (migration `2026_12_01_100000`); cek status dari perangkat lain bersama No KK |
| status | VARCHAR(20) | DEFAULT 'pending' | `pending` \| `approved` \| `rejected` |
| requester_ip | VARCHAR(45) | NULL | |
| family_id | UUID | FK → families.id, NULL, ON DELETE SET NULL | KK di data induk: yang sudah ada saat disetujui, atau yang dibuat |
| decided_by | UUID | FK → users.id, NULL, ON DELETE SET NULL | |
| decided_at | TIMESTAMP | NULL | |
| decision_notes | TEXT | NULL | Wajib saat menolak (5–500 karakter); ditampilkan ke pengaju |
| created_at, updated_at | TIMESTAMP | NULL | |

Index: `idx_citizen_data_submissions_village_status (village_id, status)`, unique parsial `citizen_data_submissions_single_pending_unique (no_kk_hash) WHERE status = 'pending'` (satu pengajuan menunggu per No KK, juga untuk dua kiriman bersamaan).

**Tabel: citizen_data_submission_members**

Satu orang dalam pengajuan (maks. 15 per pengajuan).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK | |
| citizen_data_submission_id | BIGINT | FK → citizen_data_submissions.id, ON DELETE CASCADE | |
| nik | TEXT | NOT NULL | NIK, **terenkripsi** |
| nik_hash | VARCHAR(255) | NOT NULL | Blind index NIK (`nik:full`) |
| name | VARCHAR(100) | NOT NULL | |
| place_of_birth | TEXT | NULL | **Terenkripsi** (migration `2026_12_05_090000`; sebelumnya VARCHAR(100)) |
| date_of_birth | TEXT | NOT NULL | `Y-m-d` **terenkripsi** (`EncryptedDate`; sebelumnya DATE) |
| gender | VARCHAR(1) | NOT NULL | `L` \| `P` |
| religion | VARCHAR(20) | NULL | Nilai enum `Religion` |
| marital_status | VARCHAR(40) | NULL | Kunci `CitizenLabels::MARITAL_STATUS` (wajib di validasi) |
| last_education | VARCHAR(20) | NULL | Nilai enum `LastEducation` |
| family_role | VARCHAR(30) | NOT NULL | SHDK (`FamilyRole`); dicocokkan dengan jenis kelamin dan status kawin |
| occupation_id | BIGINT | FK → occupations.id, NULL, ON DELETE SET NULL | |
| father_name_text, mother_name_text | TEXT | NULL | **Terenkripsi** (sebelumnya VARCHAR(255)) |
| is_applicant | BOOLEAN | DEFAULT false | Anggota yang mengajukan (pemilik foto wajah) |
| ktp_photo_path | VARCHAR(255) | NULL | Foto KTP; wajib bagi anggota berusia 17+ atau pernah kawin; dihapus begitu diputuskan |
| citizen_id | UUID | FK → citizens.id, NULL, ON DELETE SET NULL | Warga yang dibuat saat disetujui |
| created_at, updated_at | TIMESTAMP | NULL | |

Index: `idx_citizen_data_submission_members_nik_hash (nik_hash)`.

### 2.7. Tabel Operasional

**Tabel operasional: push_subscriptions**

Dibuat migration package `laravel-notification-channels/webpush` (dimodifikasi untuk UUID).

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK | |
| subscribable_type, subscribable_id | VARCHAR, UUID | `uuidMorphs`, index `push_subscriptions_subscribable_morph_idx` | Pemilik (User) |
| endpoint | VARCHAR(1024) ASCII | UNIQUE | Endpoint layanan push browser |
| public_key | VARCHAR(255) | NULL | `keys.p256dh` |
| auth_token | VARCHAR(255) | NULL | `keys.auth` |
| content_encoding | VARCHAR(255) | NULL | `aesgcm` \| `aes128gcm` |
| device_label | VARCHAR(100) | NULL | Label ringkas dari User-Agent (mis. "Chrome · Android"); User-Agent mentah tidak disimpan |
| last_success_at | TIMESTAMP | NULL | Pengiriman terakhir yang berhasil (listener `RecordWebPushDelivery`) |
| last_failed_at | TIMESTAMP | NULL | Pengiriman terakhir yang gagal |
| created_at, updated_at | TIMESTAMP | NULL | |

---

**Tabel operasional: activity_log**

Dibuat oleh package `spatie/laravel-activitylog`; bukan bagian dari tabel domain inti. Tidak dibersihkan otomatis (`activitylog:clean` tidak dijadwalkan). Migration aplikasi menambahkan `event` dan `batch_uuid` ke skema package.

| Kolom | Tipe | Constraint | Keterangan |
|---|---|---|---|
| id | BIGINT | PK, AUTO INCREMENT | |
| log_name | VARCHAR(255) | NULL | Kategori log |
| description | TEXT | NOT NULL | Ringkasan aktivitas |
| subject_type, subject_id | VARCHAR(255), VARCHAR(36) | NULL | Model terdampak; di-index |
| causer_type, causer_id | VARCHAR(255), VARCHAR(36) | NULL | Aktor; NULL untuk aktivitas CLI |
| properties | JSON | NULL | Detail perubahan |
| event | VARCHAR(255) | NULL | Event model |
| batch_uuid | UUID | NULL | ID batch aktivitas |
| created_at, updated_at | TIMESTAMP | NULL | |

## 3. Ringkasan Tabel

Ada **41 tabel domain inti** dan **3 tabel operasional** (`letter_number_counters`, `activity_log`, `push_subscriptions`), total **44 tabel aplikasi non-framework**. Tabel framework Laravel (`cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, `sessions`, `password_reset_tokens`, `personal_access_tokens`) tidak dihitung.

```
Wilayah (4): villages, hamlets, rws, rts
Pengguna & Jabatan (4): users, citizens, officials, official_position_types
Data Keluarga & Sosio-Ekonomi (2): families, family_socioeconomics
Organisasi Non-Struktural (2): village_org_positions, village_org_members
Alur Approval (2): approval_flows, flow_steps
Surat (7): letter_types, letters, letter_approvals, letter_status_logs,
           letter_attachments, letter_signatures, letter_results
Saksi (1): signature_blocks
Data Hasil Layanan (2): citizen_businesses, migrant_workers
Permintaan Akun & Pengajuan Data (5): account_registrations, profile_photo_requests,
                    password_reset_requests, citizen_data_submissions,
                    citizen_data_submission_members
Integrasi (2): integration_clients, disaster_alerts
Konfigurasi (2): approval_settings, letter_expiry_reminder_settings
Konten & Komunikasi (7): notifications, news, news_categories,
                         news_category_news, village_regulations,
                         announcements, village_info_pages
Referensi (1): occupations

Total domain inti: 4 + 4 + 2 + 2 + 2 + 7 + 1 + 2 + 5 + 2 + 2 + 7 + 1 = 41 tabel
Operasional: letter_number_counters, activity_log, push_subscriptions (3 tabel)
Total aplikasi non-framework: 42 tabel
Di-drop: letter_categories (v5.3); user_signatures, signature_reset_requests (2026-10-31, TTD digital dihapus)
```

Tabel yang di-hold (detail di `TDD-06_Appendix.md`): `village_assets`, `village_finances`, `letter_hashes`, `letter_type_fields`, `letter_field_values`, `citizen_aid_eligibility`, `citizen_aid_history`, `aid_programs`. Kebutuhan "isian form dinamis" kini dipenuhi kolom JSON `letter_types.form_fields` + `letters.payload`, bukan tabel `letter_type_fields`/`letter_field_values`.

---

## 4. Indexing Strategy

Status: ✅ Aktif = ada di migration; 📋 Planned = rencana, belum di migration. Migration `2026_10_11_090600_add_performance_indexes` menambahkan index untuk kolom FK yang dipakai filter scope wilayah, pengurutan, dan eager-load (PostgreSQL tidak membuat index FK otomatis).

**Index Tabel `letters`**

| Index | Kolom | Status | Alasan |
|---|---|---|---|
| idx_letters_status | status | ✅ Aktif | Filter status |
| idx_letters_village_status | (village_id, status) | ✅ Aktif | Ringkasan surat desa per status |
| idx_letters_flow_step | (flow_id, current_step_order) | ✅ Aktif | Resolve step aktif, paling kritis |
| idx_letters_overdue | is_overdue | ✅ Aktif | Filter overdue |
| idx_letters_status_expires | (status, expires_at) | ✅ Aktif | Kandidat pengingat masa berlaku (`approved`, `expires_at` ≤ sekarang + 31 hari) |
| (auto unique) | letter_number | ✅ Aktif | Nomor surat unik |
| idx_letters_submitter_created | (submitted_by, created_at) | ✅ Aktif (performa) | Daftar "surat saya" terbaru |
| idx_letters_citizen | citizen_id | ✅ Aktif (performa) | Join ke citizens |
| idx_letters_rt / idx_letters_rw / idx_letters_hamlet | rt_id / rw_id / hamlet_id | ✅ Aktif | Scope wilayah RT/RW/Kadus |
| idx_letters_type | letter_type_id | ✅ Aktif (performa) | Filter/agregasi per jenis surat |
| idx_letters_village_submitted | (village_id, submitted_at) | ✅ Aktif (performa) | Laporan & ringkasan per periode |
| idx_letters_village_created | (village_id, created_at) | ✅ Aktif (performa) | Daftar terbaru per desa |
| idx_letters_on_behalf | on_behalf_of | 📋 Planned | Kolom selalu NULL di MVP |

**Index Tabel `letter_status_logs`**

| Index | Kolom | Status |
|---|---|---|
| idx_logs_letter | letter_id | ✅ Aktif |
| idx_logs_created | created_at | ✅ Aktif |

**Index Tabel `letter_approvals`**

| Index | Kolom | Status | Alasan |
|---|---|---|---|
| idx_approvals_letter | letter_id | ✅ Aktif | Semua approval satu surat |
| idx_approvals_deadline | deadline_at | ✅ Aktif | Lookup deadline (overdue & pengingat) |
| idx_approvals_level | (letter_id, approval_level) | ✅ Aktif | Cek keputusan level tertentu |
| idx_approvals_flow_step | flow_step_id | ✅ Aktif (performa) | Cocokkan approval pending ke step |

**Index tabel surat baru**

| Tabel | Index | Kolom | Status |
|---|---|---|---|
| letter_attachments | idx_attachments_letter_kind | (letter_id, kind) | ✅ Aktif |
| letter_signatures | idx_letter_signatures_slot | (letter_id, slot_key) | ✅ Aktif |
| letter_signatures | idx_letter_signatures_target | (target_nik_hash, status) | ✅ Aktif |
| letter_signatures | idx_letter_signatures_pair | (requested_by, target_nik_hash, status) | ✅ Aktif |
| signature_blocks | uq_signature_blocks_pair | (user_id, blocked_user_id) UNIQUE | ✅ Aktif |
| letter_number_counters | uq_letter_counters_classification | (village_id, classification_code, year) UNIQUE | ✅ Aktif |

**Index Tabel `citizens`**

| Index | Kolom | Status | Alasan |
|---|---|---|---|
| (auto unique) | nik_hash | ✅ Aktif | Validasi & pencarian NIK lengkap |
| citizens_nik_prefix6_hash_index | nik_prefix6_hash | ✅ Aktif | Pencarian 6 digit kode kecamatan (Data Penduduk) |
| citizens_nik_prefix12_hash_index | nik_prefix12_hash | ✅ Aktif | Pencarian 12-15 digit awal NIK (Data Penduduk) |
| idx_citizens_village_active | (village_id, is_active) | ✅ Aktif (performa) | Daftar & jumlah warga aktif per desa |
| idx_citizens_rt | rt_id | ✅ Aktif (performa) | Scope RT, filter daftar warga |
| idx_citizens_hamlet | hamlet_id | ✅ Aktif (performa) | Scope Kadus |
| idx_citizens_family | family_id | ✅ Aktif (performa) | Anggota KK |
| idx_citizens_name | name | 📋 Planned | Pencarian nama (saat ini `LOWER(name) LIKE`) |
| idx_citizens_residency | residency_type | 📋 Planned | |
| idx_citizens_father / idx_citizens_mother | father_id / mother_id | 📋 Planned | Pohon keluarga |

**Index Tabel `officials`**

| Index | Kolom | Status |
|---|---|---|
| idx_officials_term | (is_active, term_ends_at) | ✅ Aktif |
| idx_officials_user | user_id | ✅ Aktif (performa) |
| idx_officials_citizen | citizen_id | ✅ Aktif (performa) |
| idx_officials_village_position | (village_id, position, is_active) | ✅ Aktif (performa) |
| idx_officials_rt | rt_id | ✅ Aktif (performa) |
| idx_officials_rw / idx_officials_hamlet | rw_id / hamlet_id | 📋 Planned |

**Index tabel wilayah, akun, keluarga, konten**

| Tabel | Index | Kolom | Status |
|---|---|---|---|
| rws | idx_rws_village | village_id | ✅ Aktif |
| rws | idx_rws_hamlet | hamlet_id | ✅ Aktif (performa) |
| rts | idx_rts_village | village_id | ✅ Aktif |
| rts | idx_rts_rw | rw_id | ✅ Aktif (performa) |
| rts | idx_rts_active | is_active | 📋 Planned |
| hamlets | (unique) | (village_id, code) | ✅ Aktif |
| users | idx_users_village | village_id | ✅ Aktif (performa) |
| users | idx_users_citizen | citizen_id | ✅ Aktif (performa) |
| families | (auto unique) | no_kk_hash | ✅ Aktif |
| families | idx_families_village | village_id | ✅ Aktif (performa) |
| families | idx_families_rt | rt_id | ✅ Aktif (performa) |
| family_socioeconomics | (auto unique) | family_id | ✅ Aktif |
| occupations | occupations_village_name_ci_unique | (village_id, LOWER(name)) | ✅ Aktif |
| official_position_types | (unique) | (village_id, code) | ✅ Aktif |
| news | (unique) | slug | ✅ Aktif |
| news | idx_news_village_published | (village_id, is_published, published_at) | ✅ Aktif (performa) |
| news_categories | (unique) | (village_id, slug) | ✅ Aktif |
| notifications | (auto) | (notifiable_type, notifiable_id) | ✅ Aktif |
| notifications | idx_notif_read_at | read_at | 📋 Planned |
| push_subscriptions | morph index + unique endpoint | subscribable, endpoint | ✅ Aktif |
| account_registrations | idx_account_registrations_village_status / _citizen_status | (village_id, status) / (citizen_id, status) | ✅ Aktif |
| account_registrations | account_registrations_single_pending_unique (parsial) | citizen_id WHERE status = 'pending' | ✅ Aktif |
| profile_photo_requests | idx_profile_photo_requests_village_status / _user_status | (village_id, status) / (user_id, status) | ✅ Aktif |
| profile_photo_requests | profile_photo_requests_single_pending_unique (parsial) | user_id WHERE status = 'pending' | ✅ Aktif |
| password_reset_requests | (unique) / idx_password_reset_requests_status / _user | claim_token_hash / (status, created_at) / (user_id, status) | ✅ Aktif |
| citizen_data_submissions | idx_citizen_data_submissions_village_status | (village_id, status) | ✅ Aktif |
| citizen_data_submissions | citizen_data_submissions_single_pending_unique (parsial) | no_kk_hash WHERE status = 'pending' | ✅ Aktif |
| citizen_data_submissions | (unique) / (unique) | claim_token_hash / code | ✅ Aktif |
| citizen_data_submission_members | idx_citizen_data_submission_members_nik_hash | nik_hash | ✅ Aktif |

**Index pipeline**

| Tabel | Index | Kolom | Status |
|---|---|---|---|
| flow_steps | (auto unique) | (flow_id, step_order) | ✅ Aktif |
| flow_steps | idx_flowsteps_position | approver_position | ✅ Aktif |
| letter_types | (unique) | (village_id, code) | ✅ Aktif |

---

Data `family_socioeconomics` belum menggunakan cast enkripsi; keputusan enkripsi sosio-ekonomi belum final.

## 5. Strategi Enkripsi Field

Sistem mengelola data kependudukan warga (NIK, alamat) yang termasuk kategori data pribadi sangat sensitif sesuai UU PDP No. 27/2022. Untuk memastikan data tetap tidak terbaca meskipun terjadi kebocoran database, diterapkan enkripsi field-level menggunakan cast enkripsi Laravel hanya pada kolom yang tercantum di bawah.

**Algoritma & Implementasi**

| Aspek | Detail |
|---|---|
| Algoritma | Cipher aplikasi (`AES-256-CBC`, `config/app.php`) |
| Implementasi | Laravel built-in Encryption (`Illuminate\Contracts\Encryption\Encrypter`) |
| Key Source | `APP_KEY` di file `.env` (32-byte random key) |
| Laravel Mechanism | `$casts` property di Eloquent Model |
| Password Hashing | Argon2id (bukan enkripsi, one-way hash) |

**Field yang Dienkripsi**

| Tabel | Kolom | Alasan |
|---|---|---|
| citizens | nik | Data pribadi sangat sensitif (UU PDP) |
| families | no_kk | Data pribadi sangat sensitif, sepadan NIK |
| families | family_address | Data pribadi sensitif |
| letters | applicant_nik | NIK pemohon dalam permohonan surat |
| letters | applicant_address | Alamat pemohon dalam permohonan surat |
| users | password | Hash Argon2id (one-way hash, bukan enkripsi) |
| letter_signatures | target_nik | NIK saksi; sumber untuk menghitung ulang blind index `target_nik_hash` |
| citizen_businesses | email, phone | Kontak usaha warga, dikirim ke Cimart bila warga mendaftar |
| migrant_workers | phone, email, work_history, guardian_address/phone/email, employer_address/contact, salary_facilities | Kontak, riwayat kerja, dan data kontrak CPMI |
| password_reset_requests | claim_token_hash | SHA-256 token klaim (bukan enkripsi; token asli tidak disimpan) |
| citizen_data_submissions | no_kk, phone | No KK dan nomor HP pengaju data penduduk; `claim_token_hash` SHA-256 seperti di atas |
| citizen_data_submission_members | nik | NIK anggota yang diajukan |

Berkas privat (lampiran surat, hasil dari instansi, foto pendaftaran akun dan permintaan ganti foto, foto KK/KTP/wajah pengajuan data penduduk) disimpan tidak terenkripsi di disk `private_uploads` (`storage/app/private`) dan hanya dilayani lewat endpoint terautentikasi. `letters.snapshot` menyimpan nama pejabat (dan NIK pejabat formulir Layanan Kependudukan yang memang tercetak), tanpa gambar TTD/stempel.

**Blind Index NIK dan No KK**

Kolom terenkripsi tidak dapat di-index secara langsung karena setiap proses enkripsi menghasilkan ciphertext berbeda meski plaintext sama. Pencarian memakai kolom pendamping berisi *blind index*: HMAC-SHA256 berkunci dari nilai asal, ditulis sebagai hex huruf kecil (64 karakter).

Hash tanpa kunci (mis. SHA-256 biasa) tidak cukup untuk NIK dan No KK: keduanya berstruktur (kode wilayah, tanggal lahir, nomor urut), sehingga seluruh kemungkinan nilainya bisa dicoba dan dicocokkan dengan dump database dalam waktu singkat. Dengan HMAC, penebakan seperti itu memerlukan `BLIND_INDEX_KEY`, yang tidak pernah disimpan di database.

| Kolom | Isi | Fungsi |
|---|---|---|
| nik / applicant_nik / letter_signatures.target_nik | AES-256 ciphertext | Penyimpanan aman, hanya bisa dibaca via Eloquent |
| citizens.nik_hash, letter_signatures.target_nik_hash | HMAC NIK lengkap (`nik:full`) | Validasi unik & pencarian NIK; permintaan saksi dicocokkan dengan akun tanpa dekripsi |
| citizens.nik_prefix6_hash | HMAC 6 digit awal NIK (`nik:prefix6`) | Pencarian kode kecamatan di Data Penduduk |
| citizens.nik_prefix12_hash | HMAC 12 digit awal NIK (`nik:prefix12`) | Pencarian 12-15 digit awal di Data Penduduk |
| no_kk (families) | AES-256 ciphertext | Penyimpanan aman No KK, pola sama dengan NIK |
| no_kk_hash (families) | HMAC No KK lengkap (`no_kk:full`) | Validasi unik & pencarian No KK |
| citizen_data_submissions.no_kk_hash, citizen_data_submission_members.nik_hash | HMAC No KK / NIK lengkap | Satu pengajuan menunggu per No KK (unique parsial). Ikut dihitung ulang `blind-index:rehash` |

- **Kunci turunan per jenis index:** `hash_hkdf('sha256', BLIND_INDEX_KEY, 32, 'sid:bidx:v1:<label>')`, sehingga index NIK lengkap, prefix NIK, dan No KK tidak bisa dicocokkan satu sama lain. Kunci rate limiter (`register`, `password-reset-request`) memakai label `ratelimit`. Implementasi: `App\Support\BlindIndex`, scope `Citizen::whereNik()` dan `Family::whereNoKk()`.
- **Pencarian Data Penduduk** (`CitizenRepository`, setelah `PopulationScope` membatasi wilayah pembaca): teks dicari di nama; 16 digit lewat `nik_hash`; tepat 6 digit lewat `nik_prefix6_hash`; 12-15 digit lewat `nik_prefix12_hash` lalu NIK kandidat didekripsi dan dicocokkan dengan seluruh input. 1-5, 7-11, dan lebih dari 16 digit ditolak `422` (`IndexCitizenRequest`), karena satu-satunya cara melayaninya adalah mendekripsi seluruh warga sekecamatan. Pencarian KK dan pelanggan notifikasi tetap 16 digit.
- **Pemotongan prefix:** `BLIND_INDEX_PREFIX_BITS` (kelipatan 4; kosong = tidak dipotong) memotong kedua index prefix agar setiap nilai index dimiliki lebih banyak warga. Hasil pencarian prefix lalu diperlakukan sebagai kandidat yang dicocokkan ulang setelah dekripsi. Index lengkap tidak pernah dipotong karena dipakai unique constraint.
- **Kolom hash tidak pernah keluar lewat API** dan tidak dicatat di jejak audit (`PopulationAuditService::IGNORED_FIELDS`; `LetterSignature` menyembunyikan `target_nik` dan `target_nik_hash`).
- **Hitung ulang:** `php artisan blind-index:rehash` menghitung ulang semua index dari nilai asal yang didekripsi dengan `APP_KEY` (per batch, tanpa event model, tanpa mengubah `updated_at`; aman diulang). Wajib setelah `BLIND_INDEX_KEY` atau `BLIND_INDEX_PREFIX_BITS` diganti dan setelah restore dump dari instance lain. Pada database dari versi sebelum blind index berkunci, command ini juga mengisi `letter_signatures.target_nik` saksi lama dengan mencocokkan hash lama ke NIK warga desa atau ke isian surat; saksi manual lama yang sudah diganti tidak terpulihkan dan index-nya dikosongkan (baris itu tidak dipakai alur mana pun).

**Urutan Proses saat Surat Baru Dibuat**

1. Pemohon diambil dari akun (`citizen_id`)
2. NIK dan alamat pemohon dari data warga dienkripsi AES-256 → disimpan ke `applicant_nik` dan `applicant_address`
3. Saksi pada isian surat dicatat di `letter_signatures` (NIK terenkripsi di `target_nik`, blind index di `target_nik_hash`)
4. Simpan semua dalam satu `DB::transaction()`

**Key Management**

| Aspek | Kebijakan |
|---|---|
| Penyimpanan key | `APP_KEY` dan `BLIND_INDEX_KEY` di `.env` / `deploy/sid.env`, tidak pernah di-commit ke repository |
| Pemisahan key | `BLIND_INDEX_KEY` terpisah dari `APP_KEY` (dibuat dengan `php artisan blind-index:key`, `base64:` 32 byte) dan tidak disimpan di tempat yang sama dengan backup database |
| Backup key | Disimpan terpisah dari server (password manager / vault) |
| Rotasi `APP_KEY` | Tidak boleh diregenerate di production — semua data terenkripsi tidak dapat didekripsi jika key berubah |
| Rotasi `BLIND_INDEX_KEY` | Boleh (mis. kunci diduga bocor): isi kunci baru lalu `blind-index:rehash` dengan layanan penulis dihentikan (`deploy.sh --rehash`). Kunci lama tidak diperlukan; bila kunci hilang, langkahnya sama |
| Pemeriksaan deploy | `deploy.sh` menolak deploy dan entrypoint Docker gagal bila `APP_KEY` atau `BLIND_INDEX_KEY` kosong; di luar Docker, aplikasi gagal dengan pesan jelas saat blind index dipakai tanpa kunci |
| Environment | Key production berbeda dari key development/staging; test memakai kunci tetap di `phpunit.xml` |
