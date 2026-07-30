const express = require('express');
const path = require('path')
const Datastore = require('@seald-io/nedb')
const RutasVts = express()
const { opInventario } = require(path.join(__dirname, '../', 'inventario', 'inventario.js'))
const dbVentas = new Datastore({ filename: path.join(__dirname, '../', 'data', 'ventas.db') })
const dbDetalle = new Datastore({ filename: path.join(__dirname, '../', 'data', 'detalleVentas.db') })
const dbContadores = new Datastore({ filename: path.join(__dirname, '../', 'data', 'ContadoresVentas.db') })

const loadDb = async (db) => {
    try {
        await db.loadDatabaseAsync()
    } catch (error) {
        console.log(error);
    }
}

loadDb(dbVentas).then(() => { console.log('DB Ventas Onfire'); })
loadDb(dbDetalle).then(() => { console.log('DB Ventas Detalle Onfire'); })
loadDb(dbContadores).then(() => { console.log('DB Ventas Contadores Onfire'); })

async function obtenerSiguienteTicket() {
    let contador = await dbContadores.findOneAsync({ _id: "ticket" });
    if (!contador) {
        contador = { _id: "ticket", valor: 1 };
        await dbContadores.insertAsync(contador);
        return contador.valor;
    }
    contador.valor++;
    await dbContadores.updateAsync(
        { _id: "ticket" },
        { $set: { valor: contador.valor } }
    );
    return contador.valor;
}

const opVentas = {
    listarVentas: async () => {
        let listaVentas = await dbVentas.findAsync({})
        return listaVentas
    },

    // Añade esto dentro de const opVentas = { ... }
    buscarDetalleVenta: async (ticket) => {
        ticket = Number(ticket);
        const detalles = await dbDetalle.findAsync({ ticket });
        return detalles;
    },

    regVenta: async (productos) => {
        for (const item of productos) {
            const producto = await opInventario.buscarProducto(item.barcode);
            if (!producto) throw new Error(`El producto ${item.barcode} no existe.`);
            if (producto.stock < item.cantidad) throw new Error(`Stock insuficiente para ${producto.nombre}`);
        }

        const ticket = await obtenerSiguienteTicket();

        const subtotal = productos.reduce((total, item) => total + (item.cantidad * item.precio), 0);
        const iva = 0;
        const total = subtotal + iva;

        const venta = await dbVentas.insertAsync({ ticket, fecha: new Date(), subtotal, iva, total });

        for (const item of productos) {
            await dbDetalle.insertAsync({
                ventaId: venta._id,
                ticket: venta.ticket,
                barcode: item.barcode,
                cantidad: item.cantidad,
                precio: item.precio,
                subtotal: item.cantidad * item.precio
            });
            const salida = await opInventario.regSalida(item.barcode, item.cantidad);
            if (!salida.ok) throw new Error(salida.msg);
        }
        return venta;
    },

    // NUEVO MÉTODO PARA ELIMINAR VENTA Y RESTAURAR INVENTARIO
    eliminarVenta: async (ticket) => {
        ticket = Number(ticket);
        const venta = await dbVentas.findOneAsync({ ticket });
        if (!venta) return { ok: false, msg: "Venta no encontrada" };

        const detalles = await dbDetalle.findAsync({ ticket });

        // Regresar el stock al inventario
        for (const item of detalles) {
            await opInventario.regEntrada(item.barcode, item.cantidad);
        }

        // Eliminar encabezado y detalle de la venta
        await dbVentas.removeAsync({ ticket }, {});
        await dbDetalle.removeAsync({ ticket }, { multi: true });

        return { ok: true, msg: "Venta eliminada y stock restaurado en inventario" };
    }
}

RutasVts.get('/listaVentas', async (req, res) => {
    try {
        let lista = await opVentas.listarVentas()
        res.json(lista)
    } catch (error) {
        res.json(error)
    }
})

RutasVts.post('/newSale', async (req, res) => {
    try {
        const { productos } = req.body;
        if (!Array.isArray(productos) || productos.length === 0) {
            return res.status(400).json({ ok: false, msg: "No hay productos para vender." });
        }
        const venta = await opVentas.regVenta(productos);
        res.json({ ok: true, ticket: venta.ticket, ventaId: venta._id, total: venta.total });
    } catch (error) {
        res.status(500).json({ ok: false, msg: error.message });
    }
});

RutasVts.delete('/deleteSale/:ticket', async (req, res) => {
    try {
        const result = await opVentas.eliminarVenta(req.params.ticket);
        res.json(result);
    } catch (error) {
        res.status(500).json({ ok: false, msg: error.message });
    }
});

module.exports = { RutasVts, opVentas }