// server.js
const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const ventas = require(path.join(__dirname, 'ventas/ventas.js'))
const inventario = require(path.join(__dirname, 'inventario/inventario.js'))
const compras = require(path.join(__dirname, 'compras/compras.js'))
const informe = require(path.join(__dirname, 'informe/informe.js'))

app.use('/ui', express.static(path.join(__dirname, 'frontend', 'publico')));

app.use('/ventas', ventas.RutasVts);
app.use('/inventario', inventario.RutasInv);
app.use('/compras', compras.RutasCom);
app.use('/informe', informe.RutasInf)

app.get('/', (req, res) => {
    res.redirect('/ui/inventario.html')
})

app.listen(PORT, () => {
    console.log('Servidor onFire en puerto: ' + PORT);
});