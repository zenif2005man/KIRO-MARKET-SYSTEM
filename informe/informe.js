const express = require('express');
const path = require('path');
const RutasInf = express.Router();

// 1. Importamos tus métodos operativos de los otros módulos
const { opVentas } = require(path.join(__dirname, '../', 'ventas', 'ventas.js'));
const { opCompras } = require(path.join(__dirname, '../', 'compras', 'compras.js'));
const { opInventario } = require(path.join(__dirname, '../', 'inventario', 'inventario.js'))

RutasInf.get('/semanal', async (req, res) => {
    try {
        const haceUnaSemana = new Date();
        haceUnaSemana.setDate(haceUnaSemana.getDate() - 7);

        // 2. Extraer TODAS las ventas y filtrar la semana
        const todasLasVentas = await opVentas.listarVentas();
        const ventasSemana = todasLasVentas.filter(v => new Date(v.fecha) >= haceUnaSemana);

        if (ventasSemana.length === 0) {
            return res.json({ transacciones: 0, clientesNuevos: "N/A", ingresosBrutos: 0, utilidades: 0, margenUtilidad: 0, ticketPromedio: 0, articulosPorTicket: 0 });
        }

        let ingresosBrutos = 0;
        let detallesVentasSemana = [];

        // 3. Extraer el DETALLE de las ventas de la semana usando el nuevo método
        for (const venta of ventasSemana) {
            ingresosBrutos += venta.total;
            const detalles = await opVentas.buscarDetalleVenta(venta.ticket);
            detallesVentasSemana.push(...detalles);
        }

        const barcodesVendidos = [...new Set(detallesVentasSemana.map(d => d.barcode))];

        // 4. Extraer TODAS las compras para calcular el Costo Promedio Ponderado
        const todasLasCompras = await opCompras.mostrarCompras();
        let todosLosDetallesCompras = [];

        for (const compra of todasLasCompras) {
            const detallesCompra = await opCompras.buscarCompra(compra.folio);
            todosLosDetallesCompras.push(...detallesCompra);
        }

        // 5. Calcular el Costo Promedio por producto
        const costoPromedioPorProducto = {};

        barcodesVendidos.forEach(barcode => {
            const comprasDelProducto = todosLosDetallesCompras.filter(c => c.barcode === barcode);

            if (comprasDelProducto.length > 0) {
                let dineroTotal = 0;
                let piezasTotales = 0;

                comprasDelProducto.forEach(compra => {
                    dineroTotal += (compra.costo * compra.cantidad);
                    piezasTotales += compra.cantidad;
                });

                costoPromedioPorProducto[barcode] = dineroTotal / piezasTotales;
            } else {
                costoPromedioPorProducto[barcode] = null; // No hay historial de compra
            }
        });

        // 6. Procesar los costos finales cruzando ventas con compras
        let costoTotalMercanciaVendida = 0;
        let totalArticulosVendidos = 0;

        for (const detalle of detallesVentasSemana) {
            totalArticulosVendidos += detalle.cantidad;
            let costoUnitario = costoPromedioPorProducto[detalle.barcode];

            // Fallback: Si no existe historial en compras, extraemos el costo actual desde opInventario
            if (costoUnitario === null) {
                const productoInv = await opInventario.buscarProducto(detalle.barcode);
                costoUnitario = productoInv ? productoInv.costo : 0;
            }

            costoTotalMercanciaVendida += (costoUnitario * detalle.cantidad);
        }

        // 7. Generar los KPIs
        const transacciones = ventasSemana.length;
        const utilidades = ingresosBrutos - costoTotalMercanciaVendida;
        const margenUtilidad = ingresosBrutos > 0 ? (utilidades / ingresosBrutos) * 100 : 0;
        const ticketPromedio = transacciones > 0 ? (ingresosBrutos / transacciones) : 0;
        const articulosPorTicket = transacciones > 0 ? (totalArticulosVendidos / transacciones) : 0;

        // 8. Enviar al Frontend
        res.json({
            transacciones,
            clientesNuevos: "N/A",
            ingresosBrutos,
            utilidades,
            margenUtilidad,
            ticketPromedio,
            articulosPorTicket
        });

    } catch (error) {
        console.error("Error al generar informes:", error);
        res.status(500).json({ msg: "Error al procesar los datos de las operaciones.", error: error.message });
    }
});

module.exports = { RutasInf };