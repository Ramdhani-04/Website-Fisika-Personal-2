# Bahan Ajar Digital Gelombang Bunyi

Website statis untuk ruang belajar Fisika kelas XI/F. Guru membuat room materi dan room evaluasi; room yang tersimpan akan muncul di sisi Siswa.

## Membuka website

1. Simpan folder proyek ini secara utuh.
2. Buka `index.html` langsung di browser atau klik dua kali `Mulai Website.bat`.
3. Website berjalan sebagai halaman lokal; tidak perlu menyalakan atau membiarkan server berjalan.
4. Masuk sebagai Guru untuk membuat room materi/evaluasi, atau sebagai Siswa untuk membuka room yang sudah dibuat.

Website tidak memerlukan instalasi atau server lokal. Video pembelajaran ditambahkan dengan mengunggah file dari perangkat dan diputar langsung di halaman. Tautan video YouTube lama tetap dapat dibuka melalui tab baru. Lab virtual tertaut memerlukan koneksi internet. Materi lama hasil Word tetap tersimpan sebagai aset proyek, tetapi tidak ditampilkan di halaman Siswa.

Layar masuk dan registrasi menyimpan akun hanya di browser/perangkat yang digunakan. Username harus menyertakan `@`, kata sandi minimal enam karakter, dan kata sandi disimpan sebagai hash PBKDF2 bersalt. Room, aktivitas siswa, jawaban, nilai, dan berkas unggahan juga memakai penyimpanan browser lokal; data tidak tersinkron ke perangkat lain. Pemantauan kelas lintas perangkat memerlukan backend/database bersama.

Di halaman masuk tersedia **Masuk sebagai siswa demo** untuk membuka bahan ajar publik tanpa registrasi. Akun demo dibuat lokal pada setiap perangkat, sehingga siapa pun dapat mencoba materi dan latihan, tetapi progres dan jawaban demo tidak dibagikan ke perangkat lain atau Guru.

## Menerbitkan bahan ajar melalui GitHub Pages

1. Di browser yang berisi materi Guru, masuk sebagai Guru lalu buka **Materi pembelajaran** dan pilih **Ekspor bahan ajar**.
2. Unduh file indeks dan semua bagian GZIP yang ditampilkan, lalu salin semuanya ke folder yang sama dengan `index.html`. Paket ini juga memuat room evaluasi sebagai latihan publik, tanpa kunci jawaban. Tiap bagian maksimal 80 MiB agar tidak melewati batas ukuran satu file GitHub.
3. Unggah seluruh isi folder website ke repositori GitHub. File JSON tersebut memuat room materi dan media yang digunakan; akun, jawaban siswa, dan nilai tidak ikut diekspor.
4. Aktifkan GitHub Pages pada repositori. Siswa yang membuka website dan masuk akan memuat materi dari paket JSON tersebut.
5. Setelah materi diubah, ekspor kembali file JSON dan unggah versi terbaru ke repositori.

GitHub Pages hanya menerbitkan berkas statis. Website menggabungkan semua bagian dan mendekompresi paket GZIP saat siswa masuk. Room evaluasi yang diekspor tampil sebagai latihan publik: siswa bisa mengisi dan mengumpulkan latihan di browsernya, tetapi jawaban tidak terkirim ke Guru dan tidak menghasilkan nilai. Akun dan pekerjaan siswa tetap tersimpan lokal pada browser masing-masing; fitur ini membagikan bahan ajar dan latihan, bukan menyinkronkan data kelas.

## Berkas utama

- `index.html` — halaman website.
- `styles.css` — tampilan responsif.
- `app.js` — ruang Siswa, materi dinamis, pengerjaan, dan pengumpulan evaluasi.
- `teacher.js` — dasbor Guru, pembuatan room Bab/submateri dan room soal, pemantauan, serta penilaian.
- `learning-store.js` — penyimpanan room, aktivitas, dan berkas lokal browser.
- `start-website.ps1` dan `Mulai Website.bat` — membuka `index.html` langsung di browser.
- `assets/docx-media/` — aset dari dokumen Word terdahulu yang tidak ditampilkan di ruang Siswa.
