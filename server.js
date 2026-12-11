const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASS = '45541003Fede2023$$$$$$';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const uploadsDir = path.join(__dirname, 'public', 'uploads');
const privadosDir = path.join(__dirname, 'privados');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
if (!fs.existsSync(privadosDir)) fs.mkdirSync(privadosDir, { recursive: true });

const DB_FILE = path.join(__dirname, 'db.json');
let db = { libros: [], codigos: {} };
if (fs.existsSync(DB_FILE)) {
  db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
function guardarDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, file.fieldname === 'libroCompleto' ? privadosDir : uploadsDir);
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

function verificarAdmin(req, res, next) {
  if (req.headers['x-admin-password'] !== ADMIN_PASS) {
    return res.status(401).json({ error: 'Contraseña incorrecta' });
  }
  next();
}

app.get('/api/libros', (req, res) => {
  const librosPublicos = db.libros.map(({ archivoPrivado, ...resto }) => resto);
  res.json(librosPublicos);
});

app.post(
  '/api/libros',
  verificarAdmin,
  upload.fields([
    { name: 'portada', maxCount: 1 },
    { name: 'vistaPrevia', maxCount: 1 },
    { name: 'libroCompleto', maxCount: 1 }
  ]),
  (req, res) => {
    try {
      const { titulo, descripcion, precio } = req.body;
      const portadaFile = req.files['portada']?.[0];
      const vistaPreviaFile = req.files['vistaPrevia']?.[0];
      const libroCompletoFile = req.files['libroCompleto']?.[0];

      if (!titulo || !precio || !portadaFile || !libroCompletoFile) {
        return res.status(400).json({ error: 'Faltan datos obligatorios' });
      }

      const nuevoLibro = {
        id: Date.now().toString(),
        titulo,
        descripcion: descripcion || '',
        precio: parseFloat(precio).toFixed(2),
        portadaUrl: '/uploads/' + portadaFile.filename,
        vistaPreviaUrl: vistaPreviaFile ? '/uploads/' + vistaPreviaFile.filename : '',
        archivoPrivado: libroCompletoFile.filename
      };

      db.libros.push(nuevoLibro);
      guardarDB();
      res.json({ mensaje: 'Libro publicado', libro: nuevoLibro });
    } catch (err) {
      res.status(500).json({ error: 'Error al subir el libro' });
    }
  }
);

app.delete('/api/libros/:id', verificarAdmin, (req, res) => {
  const index = db.libros.findIndex((l) => l.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Libro no encontrado' });

  const libro = db.libros[index];
  try {
    if (libro.portadaUrl) fs.unlinkSync(path.join(__dirname, 'public', libro.portadaUrl));
    if (libro.vistaPreviaUrl) fs.unlinkSync(path.join(__dirname, 'public', libro.vistaPreviaUrl));
    if (libro.archivoPrivado) fs.unlinkSync(path.join(privadosDir, libro.archivoPrivado));
  } catch (e) {}

  db.libros.splice(index, 1);
  guardarDB();
  res.json({ mensaje: 'Libro eliminado' });
});

app.post('/api/generar-codigo', verificarAdmin, (req, res) => {
  const libro = db.libros.find((l) => l.id === req.body.libroId);
  if (!libro) return res.status(404).json({ error: 'Libro no encontrado' });

  const codigo = 'FS-' + Math.random().toString(36).substring(2, 8).toUpperCase();
  db.codigos[codigo] = { libroId: libro.id, usado: false };
  guardarDB();
  res.json({ codigo, titulo: libro.titulo });
});

app.get('/api/canjear/:codigo', (req, res) => {
  const codigo = req.params.codigo.trim().toUpperCase();
  const registro = db.codigos[codigo];

  if (!registro) {
    return res.status(404).send('<h2 style="font-family:sans-serif;text-align:center;margin-top:50px;">Código inválido</h2><p style="text-align:center;"><a href="/">Volver a la librería</a></p>');
  }

  const libro = db.libros.find((l) => l.id === registro.libroId);
  if (!libro) return res.status(404).send('Libro no disponible');

  res.download(path.join(privadosDir, libro.archivoPrivado), `${libro.titulo}.pdf`);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor corriendo en el puerto ${PORT}`);
});
