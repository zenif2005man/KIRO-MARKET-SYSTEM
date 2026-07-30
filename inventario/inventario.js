const express = require('express');
const path = require('path')
const Datastore = require('@seald-io/nedb')
const RutasInv = express()
const db = new Datastore({ filename: path.join(__dirname, '../', 'data', 'inventario.db') })
db.loadDatabaseAsync().then(() => {
    console.log('Inventario DB onFire!!');
}).catch(() => {
    console.log('No se puedo cargar la DB Inventario.');

})

const opInventario = {
    nuevoProducto: async (barcode, nombre, costo, precio) => {
        const newProduct = { barcode, nombre, costo, precio, entradas: 0, salidas: 0, stock: 0 }
        try {
            await db.insertAsync(newProduct)
        } catch (error) {
            return { msg: 'No se pudo crear el producto.' }
        }
    },
    eliminarProducto: async (barcode) => {
        try {
            const numRemoved = await db.removeAsync({ barcode }, {});
            if (numRemoved === 0) {
                return { ok: false, msg: "El producto no existe." };
            }
            return { ok: true, msg: "Producto eliminado exitosamente." };
        } catch (error) {
            throw new Error("Error al eliminar el producto");
        }
    },
    regSalida: async (barcode, cantidad) => {
        const producto = await db.findOneAsync({ barcode });
        if (!producto) {
            return { ok: false, msg: "El producto no existe." };
        }
        if (producto.stock < cantidad) {
            return { ok: false, msg: "Stock insuficiente." };
        }
        await db.updateAsync(
            { barcode },
            {
                $inc: {
                    salidas: cantidad,
                    stock: -cantidad
                }
            }
        );
        return { ok: true, msg: "Salida registrada." };
    },
    regEntrada: async (barcode, cantidad) => {
        const producto = await db.findOneAsync({ barcode });
        if (!producto) {
            return { ok: false, msg: "El producto no existe." };
        }
        await db.updateAsync(
            { barcode },
            {
                $inc: {
                    entradas: cantidad,
                    stock: cantidad
                }
            }
        );
        return { ok: true, msg: "Entrada registrada." };
    },
    listarProductos: async () => {
        const productos = await db.findAsync({})
        return productos
    },
    buscarProducto: async (barcode) => {
        const productos = await db.findAsync({ barcode });
        return productos.length > 0 ? productos[0] : null;
    }
}


RutasInv.get('/', async (req, res) => {
    try {
        let lista = await opInventario.listarProductos()
        res.json(lista)
    } catch (error) {
        console.log("No se puede obtener lista de productos");

    }
});

RutasInv.post('/newProduct', async (req, res) => {
    const { barcode, nombre, costo, precio } = req.body

    if (!barcode || !nombre || !costo || !precio) {
        res.json({ msg: "Faltan datos, no se puede crear el nuevo producto" })
    } else {
        try {
            await opInventario.nuevoProducto(barcode, nombre, costo, precio)
            res.json({ barcode, nombre, costo, precio })
        } catch (error) {
            res.json({ msg: "No se puedo guardar el nuevo preoducto" })
        }
    }
})

RutasInv.delete('/deleteProduct/:barcode', async (req, res) => {
    try {
        const result = await opInventario.eliminarProducto(req.params.barcode);
        res.json(result);
    } catch (error) {
        res.status(500).json({ ok: false, msg: error.message });
    }
});



module.exports = { RutasInv, opInventario }