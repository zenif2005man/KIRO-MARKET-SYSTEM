const express = require('express');
const path = require('path')
const Datastore = require('@seald-io/nedb')
const RutasCom = express()
const dbCompras = new Datastore({ filename: path.join(__dirname, '../', 'data', 'compras.db') })
const dbDetalleCompras = new Datastore({ filename: path.join(__dirname, '../', 'data', 'detalleCompras.db') })
const dbContadores = new Datastore({ filename: path.join(__dirname, '../', 'data', 'ContadorCompras.db') })

const loadDb = async (db) => {
    try { await db.loadDatabaseAsync() } catch (error) { console.log(error); }
}

loadDb(dbCompras).then(() => { console.log('\nCompras DB onFire!!'); })
loadDb(dbDetalleCompras).then(() => { console.log('\nDetalle Compras DB onFire!!'); })
loadDb(dbContadores).then(() => { console.log('\nContador Compras DB onFire!!'); })

const { opInventario } = require(path.join(__dirname, '../', 'inventario', 'inventario.js'))

async function obtenerSiguienteFolioCompra() {
    let contador = await dbContadores.findOneAsync({ _id: "FolioCompra" });
    if (!contador) {
        contador = { _id: "FolioCompra", valor: 1 };
        await dbContadores.insertAsync(contador);
        return contador.valor;
    }
    contador.valor++;
    await dbContadores.updateAsync(
        { _id: "FolioCompra" },
        { $set: { valor: contador.valor } }
    );
    return contador.valor;
}

const opCompras = {
    buscarCompra: async (folio) => {
        try {
            const compras = await dbDetalleCompras.findAsync({ folio })
            return compras
        } catch (e) {
            console.log(e);
        }
    },

    mostrarCompras: async () => {
        const compras = await dbCompras.findAsync({})
        return compras
    },

    regCompra: async (productos) => {
        for (const item of productos) {
            const producto = await opInventario.buscarProducto(item.barcode);
            if (!producto) throw new Error(`El producto ${item.barcode} no existe.`);
        }

        const folio = await obtenerSiguienteFolioCompra();
        const total = productos.reduce((t, p) => t + (p.cantidad * p.costo), 0);

        const compra = await dbCompras.insertAsync({ folio, fecha: new Date(), total });

        for (const item of productos) {
            await dbDetalleCompras.insertAsync({
                compraId: compra._id, folio: compra.folio,
                barcode: item.barcode, cantidad: item.cantidad, costo: item.costo,
                subtotal: item.cantidad * item.costo
            });

            const entrada = await opInventario.regEntrada(item.barcode, item.cantidad);
            if (!entrada.ok) throw new Error(entrada.msg);
        }
        return compra;
    },

    // NUEVO MÉTODO PARA ELIMINAR COMPRA Y DESCONTAR INVENTARIO
    eliminarCompra: async (folio) => {
        folio = Number(folio);
        const compra = await dbCompras.findOneAsync({ folio });
        if (!compra) return { ok: false, msg: "Compra no encontrada" };

        const detalles = await dbDetalleCompras.findAsync({ folio });

        // 1. Verificar que podamos hacer el descuento de todos los productos
        // sin que el inventario quede en negativo
        for (const item of detalles) {
            const prod = await opInventario.buscarProducto(item.barcode);
            if (!prod || prod.stock < item.cantidad) {
                throw new Error(`Stock insuficiente para revertir la compra del producto ${item.barcode}`);
            }
        }

        // 2. Descontar del inventario
        for (const item of detalles) {
            await opInventario.regSalida(item.barcode, item.cantidad);
        }

        // 3. Eliminar la compra y los detalles
        await dbCompras.removeAsync({ folio }, {});
        await dbDetalleCompras.removeAsync({ folio }, { multi: true });

        return { ok: true, msg: "Compra eliminada y stock descontado del inventario" };
    }
}

RutasCom.get("/listaCompras", async (req, res) => {
    try {
        let compras = await opCompras.mostrarCompras()
        res.json(compras)
    } catch (error) { res.send(error) }
})

RutasCom.post("/buscarCompra", async (req, res) => {
    try {
        if (!req.body.folio) return res.json({ msg: "No se puede hacer la busqueda sin el folio" });
        let compra = await opCompras.buscarCompra(req.body.folio)
        res.json(compra)
    } catch (error) { res.send(error) }
})

RutasCom.post("/registrar", async (req, res) => {
    try {
        const { productos } = req.body;
        if (!Array.isArray(productos) || productos.length === 0) {
            return res.status(400).json({ ok: false, msg: "No hay productos." });
        }
        const compra = await opCompras.regCompra(productos);
        res.json({ ok: true, folio: compra.folio, compraId: compra._id, total: compra.total });
    } catch (error) {
        res.status(500).json({ ok: false, msg: error.message });
    }
});

RutasCom.delete('/deleteCompra/:folio', async (req, res) => {
    try {
        const result = await opCompras.eliminarCompra(req.params.folio);
        res.json(result);
    } catch (error) {
        res.status(500).json({ ok: false, msg: error.message });
    }
});

module.exports = { RutasCom, opCompras }