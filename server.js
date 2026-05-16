// routes/quiz.js
const router = require('express').Router();
const { pool } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');

function genKode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// GET semua quiz milik guru
router.get('/', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT q.*, COUNT(s.id) as jumlah_soal,
        (SELECT COUNT(*) FROM peserta p WHERE p.quiz_id = q.id) as jumlah_peserta
       FROM quiz q LEFT JOIN soal s ON s.quiz_id = q.id
       WHERE q.guru_id = ? GROUP BY q.id ORDER BY q.created_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, data: rows });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

// GET detail quiz + soal
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const [quiz] = await pool.execute('SELECT * FROM quiz WHERE id=? AND guru_id=?', [req.params.id, req.user.id]);
    if (!quiz[0]) return res.status(404).json({ success: false, message: 'Quiz tidak ditemukan.' });
    const [soal] = await pool.execute('SELECT * FROM soal WHERE quiz_id=? ORDER BY urutan', [req.params.id]);
    res.json({ success: true, data: { ...quiz[0], soal } });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

// POST buat quiz baru
router.post('/', authMiddleware, async (req, res) => {
  const { judul, kelas, timer_per_soal } = req.body;
  if (!judul || !kelas) return res.status(400).json({ success: false, message: 'Judul & kelas wajib!' });
  try {
    let kode = genKode();
    // Pastikan kode unik
    let [cek] = await pool.execute('SELECT id FROM quiz WHERE kode=?', [kode]);
    while (cek.length > 0) { kode = genKode(); [cek] = await pool.execute('SELECT id FROM quiz WHERE kode=?', [kode]); }
    const [r] = await pool.execute(
      'INSERT INTO quiz (judul,kelas,kode,timer_per_soal,guru_id) VALUES (?,?,?,?,?)',
      [judul, kelas, kode, timer_per_soal || 20, req.user.id]
    );
    res.json({ success: true, message: 'Quiz berhasil dibuat!', id: r.insertId, kode });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

// DELETE quiz
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    await pool.execute('DELETE FROM quiz WHERE id=? AND guru_id=?', [req.params.id, req.user.id]);
    res.json({ success: true, message: 'Quiz dihapus.' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

// POST tambah soal ke quiz
router.post('/:id/soal', authMiddleware, async (req, res) => {
  const { pertanyaan, pilihan_a, pilihan_b, pilihan_c, pilihan_d, jawaban_benar, poin } = req.body;
  if (!pertanyaan || !pilihan_a || !pilihan_b || !pilihan_c || !pilihan_d || !jawaban_benar)
    return res.status(400).json({ success: false, message: 'Semua field soal wajib diisi!' });
  try {
    const [cek] = await pool.execute('SELECT id FROM quiz WHERE id=? AND guru_id=?', [req.params.id, req.user.id]);
    if (!cek[0]) return res.status(403).json({ success: false, message: 'Bukan quiz kamu.' });
    const [cnt] = await pool.execute('SELECT COUNT(*) as c FROM soal WHERE quiz_id=?', [req.params.id]);
    const urutan = cnt[0].c + 1;
    await pool.execute(
      'INSERT INTO soal (quiz_id,urutan,pertanyaan,pilihan_a,pilihan_b,pilihan_c,pilihan_d,jawaban_benar,poin) VALUES (?,?,?,?,?,?,?,?,?)',
      [req.params.id, urutan, pertanyaan, pilihan_a, pilihan_b, pilihan_c, pilihan_d, jawaban_benar, poin || 100]
    );
    res.json({ success: true, message: 'Soal ditambahkan!' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

// DELETE soal
router.delete('/:quizId/soal/:soalId', authMiddleware, async (req, res) => {
  try {
    await pool.execute(
      'DELETE s FROM soal s JOIN quiz q ON s.quiz_id=q.id WHERE s.id=? AND q.guru_id=?',
      [req.params.soalId, req.user.id]
    );
    res.json({ success: true, message: 'Soal dihapus.' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

// GET hasil quiz (leaderboard final)
router.get('/:id/hasil', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT p.nama, p.avatar, p.skor,
        (SELECT COUNT(*) FROM jawaban j WHERE j.peserta_id=p.id AND j.benar=1) as benar,
        (SELECT COUNT(*) FROM jawaban j WHERE j.peserta_id=p.id) as total_jawab
       FROM peserta p WHERE p.quiz_id=? ORDER BY p.skor DESC`,
      [req.params.id]
    );
    res.json({ success: true, data: rows });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

module.exports = router;
