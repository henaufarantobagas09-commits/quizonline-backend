// config/database.js
const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  ssl: process.env.DB_HOST !== 'localhost' ? { rejectUnauthorized: false } : false
});

async function initializeDatabase() {
  const conn = await pool.getConnection();
  try {
    // users: guru saja yang perlu akun
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role ENUM('guru') NOT NULL DEFAULT 'guru',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // quiz: satu set soal = satu quiz
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS quiz (
        id INT AUTO_INCREMENT PRIMARY KEY,
        judul VARCHAR(150) NOT NULL,
        kelas VARCHAR(20) NOT NULL,
        kode VARCHAR(8) UNIQUE NOT NULL,
        status ENUM('menunggu','aktif','selesai') DEFAULT 'menunggu',
        soal_aktif INT DEFAULT 0,
        timer_per_soal INT DEFAULT 20,
        guru_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (guru_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // soal dalam quiz
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS soal (
        id INT AUTO_INCREMENT PRIMARY KEY,
        quiz_id INT NOT NULL,
        urutan INT NOT NULL,
        pertanyaan TEXT NOT NULL,
        pilihan_a VARCHAR(300) NOT NULL,
        pilihan_b VARCHAR(300) NOT NULL,
        pilihan_c VARCHAR(300) NOT NULL,
        pilihan_d VARCHAR(300) NOT NULL,
        jawaban_benar ENUM('a','b','c','d') NOT NULL,
        poin INT DEFAULT 100,
        FOREIGN KEY (quiz_id) REFERENCES quiz(id) ON DELETE CASCADE
      )
    `);

    // peserta yang join quiz (tidak perlu akun)
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS peserta (
        id INT AUTO_INCREMENT PRIMARY KEY,
        quiz_id INT NOT NULL,
        nama VARCHAR(100) NOT NULL,
        avatar VARCHAR(10) DEFAULT '🐶',
        skor INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (quiz_id) REFERENCES quiz(id) ON DELETE CASCADE
      )
    `);

    // jawaban peserta
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS jawaban (
        id INT AUTO_INCREMENT PRIMARY KEY,
        peserta_id INT NOT NULL,
        soal_id INT NOT NULL,
        jawaban ENUM('a','b','c','d') NOT NULL,
        benar TINYINT(1) DEFAULT 0,
        poin_dapat INT DEFAULT 0,
        waktu_jawab DECIMAL(5,2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (peserta_id) REFERENCES peserta(id) ON DELETE CASCADE,
        FOREIGN KEY (soal_id) REFERENCES soal(id) ON DELETE CASCADE
      )
    `);

    // Default guru account
    const bcrypt = require('bcryptjs');
    const [ex] = await conn.execute("SELECT id FROM users WHERE username='guru' LIMIT 1");
    if (ex.length === 0) {
      const hash = await bcrypt.hash('guru123', 10);
      await conn.execute("INSERT INTO users (username,password,role) VALUES ('guru',?,'guru')", [hash]);
      console.log('✅ Akun guru default: username=guru, password=guru123');
    }

    console.log('✅ Database Quiz Online siap!');
  } finally {
    conn.release();
  }
}

module.exports = { pool, initializeDatabase };
