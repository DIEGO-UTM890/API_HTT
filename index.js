const express = require('express');
const cors = require('cors');
const { randomUUID } = require('crypto');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json()); // Para parsear el body de las peticiones como JSON

// Semilla en memoria (H1)
let productos = [
  { id: randomUUID(), nombre: "Lapicero", precio: 15.5, stock: 100, activo: true },
  { id: randomUUID(), nombre: "Cuaderno", precio: 45, stock: 50, activo: true },
];

// ------------------------------------------------------------------
// --- Utilidades de Validación ---
// ------------------------------------------------------------------

const isBoolean = v => typeof v === 'boolean';
const isNumber = v => typeof v === 'number' && !Number.isNaN(v);
const validKeys = new Set(['nombre','precio','stock','activo']);

function validarProductoCompleto(body) {
  if (typeof body?.nombre !== 'string' || body.nombre.trim() === '') return 'nombre inválido';
  if (!isNumber(body?.precio) || body.precio < 0) return 'precio inválido';
  if (!isNumber(body?.stock) || body.stock < 0) return 'stock inválido';
  if (!isBoolean(body?.activo)) return 'activo inválido';
  return null;
}

function limpiarPatch(body) {
  const out = {};
  for (const k of Object.keys(body || {})) {
    if (validKeys.has(k)) out[k] = body[k];
  }
  return out;
}

// ------------------------------------------------------------------
// --- Rutas CRUD ---
// ------------------------------------------------------------------

// GET /productos (Lista con filtros: H1)
app.get('/productos', (req, res) => {
  let out = [...productos];
  const { minPrecio, maxPrecio, activo } = req.query;

  // Filtro por minPrecio
  if (minPrecio !== undefined) {
    const n = Number(minPrecio);
    if (Number.isNaN(n)) return res.status(400).json({ error: 'minPrecio debe ser numérico' }); // 400 Bad Request
    out = out.filter(p => p.precio >= n);
  }

  // Filtro por maxPrecio
  if (maxPrecio !== undefined) {
    const n = Number(maxPrecio);
    if (Number.isNaN(n)) return res.status(400).json({ error: 'maxPrecio debe ser numérico' }); // 400 Bad Request
    out = out.filter(p => p.precio <= n); 
  }

  // Filtro por activo
  if (activo !== undefined) {
    if (!['true','false'].includes(String(activo))) {
      return res.status(400).json({ error: 'activo debe ser true o false' }); // 400 Bad Request
    }
    const b = String(activo) === 'true';
    out = out.filter(p => p.activo === b);
  }
  
  // 200 OK
  res.json(out);
});

// GET /productos/:id (Detalle: H1)
app.get('/productos/:id', (req, res) => {
  const prod = productos.find(p => p.id === req.params.id);
  
  if (!prod) return res.status(404).json({ error: 'No encontrado' }); // 404 Not Found
  
  // 200 OK
  res.json(prod);
});

// POST /productos (Creación: H2)
app.post('/productos', (req, res) => {
  // Validación de datos (422 Unprocessable Entity)
  const err = validarProductoCompleto(req.body);
  if (err) return res.status(422).json({ error: err });

  const nuevo = {
    id: randomUUID(),
    nombre: req.body.nombre.trim(),
    precio: req.body.precio,
    stock: req.body.stock,
    activo: req.body.activo
  };
  
  productos.push(nuevo);
  
  // 201 Created + Header Location
  res.status(201)
     .set('Location', `/productos/${nuevo.id}`) 
     .json(nuevo);
});

// PUT /productos/:id (Reemplazo/Upsert: H3)
app.put('/productos/:id', (req, res) => {
  // Validación de datos (422 Unprocessable Entity)
  const err = validarProductoCompleto(req.body);
  if (err) return res.status(422).json({ error: err });

  const idx = productos.findIndex(p => p.id === req.params.id);
  const reemplazo = {
    id: req.params.id, // Se asegura que el ID sea el de la URL
    nombre: req.body.nombre.trim(),
    precio: req.body.precio,
    stock: req.body.stock,
    activo: req.body.activo
  };

  if (idx === -1) {
    // Si no existe, crea (Upsert)
    productos.push(reemplazo);
    // 201 Created + Header Location
    return res.status(201)
              .set('Location', `/productos/${reemplazo.id}`)
              .json(reemplazo);
  } else {
    // Si existe, actualiza (200 OK)
    productos[idx] = reemplazo;
    return res.json(reemplazo);
  }
});

// PATCH /productos/:id (Modificación parcial: H4)
app.patch('/productos/:id', (req, res) => {
  const idx = productos.findIndex(p => p.id === req.params.id);
  
  if (idx === -1) return res.status(404).json({ error: 'No encontrado' }); // 404 Not Found
  
  const cambios = limpiarPatch(req.body); // Solo claves válidas

  // Validaciones mínimas de los campos que vienen (422 Unprocessable Entity)
  if ('nombre' in cambios) {
    if (typeof cambios.nombre !== 'string' || cambios.nombre.trim() === '') {
      return res.status(422).json({ error: 'nombre inválido' });
    }
    cambios.nombre = cambios.nombre.trim();
  }
  
  if ('precio' in cambios && (!isNumber(cambios.precio) || cambios.precio < 0)) {  
    return res.status(422).json({ error: 'precio inválido' });
  }
  
  if ('stock' in cambios && (!isNumber(cambios.stock) || cambios.stock < 0)) {
    return res.status(422).json({ error: 'stock inválido' });
  }
  
  if ('activo' in cambios && !isBoolean(cambios.activo)) {
    return res.status(422).json({ error: 'activo inválido' });
  }

  // Aplicar cambios (200 OK)
  productos[idx] = { ...productos[idx], ...cambios };
  res.json(productos[idx]);
});

// DELETE /productos/:id (Borrado: H3)
app.delete('/productos/:id', (req, res) => {
  const lenBefore = productos.length;
  // Filtrar todos excepto el que coincide con el ID
  productos = productos.filter(p => p.id !== req.params.id);
  
  if (productos.length === lenBefore) {
    // Si la longitud no cambia, significa que no se encontró el ID
    return res.status(404).json({ error: 'No encontrado' }); // 404 Not Found
  }
  
  // 204 No Content (Éxito idempotente)
  return res.status(204).send();
});


// ------------------------------------------------------------------
// --- Manejo de Errores Global y Servidor (H4) ---
// ------------------------------------------------------------------

// Manejador de 404 genérico para rutas no definidas
app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

// Manejador de errores interno (500 Internal Server Error)
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

// Inicio del servidor
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API escuchando en http://localhost:${PORT}`));