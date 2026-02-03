const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const Database = require('../database/database');
const schedule = require('node-schedule');
const USBDetector = require('./usb-detector');

// Variables globales
let mainWindow;
let db;
let usbDetector;

// 🔧 CONFIGURACIÓN USB PORTABLE
function setupUSB() {
    usbDetector = new USBDetector();
    
    // Solo verificar USB en producción
    if (app.isPackaged) {
        if (!usbDetector.detectUSB()) {
            dialog.showErrorBox(
                'Acceso Denegado',
                'Esta aplicación solo puede ejecutarse desde una unidad USB.\n\n' +
                'Por favor, copie toda la carpeta de la aplicación a una USB y ejecútela desde allí.'
            );
            app.quit();
            return false;
        }
        
        const validation = usbDetector.validateUSB();
        if (!validation.valid) {
            dialog.showErrorBox('USB Requerido', validation.message);
            app.quit();
            return false;
        }
        
        console.log('✅ Modo USB activado');
    } else {
        console.log('🛠️  Modo desarrollo (sin verificación USB)');
    }
    
    return true;
}

// Obtener ruta de base de datos
function getDatabasePath() {
    if (usbDetector && usbDetector.isRunningFromUSB) {
        const usbDataPath = usbDetector.getUSBDataPath();
        return path.join(usbDataPath, 'database.db');
    }
    
    // Modo desarrollo o sin USB
    if (app.isPackaged) {
        return path.join(app.getPath('userData'), 'database.db');
    } else {
        return path.join(__dirname, '..', '..', 'database.db');
    }
}

// Programar backup diario
function programarBackupDiario() {
    schedule.scheduleJob('0 2 * * *', async () => {
        try {
            console.log('🔄 Iniciando backup automático diario...');
            const result = await db.hacerBackupAutomatico();
            console.log(result.message);
            
            const integridad = await db.verificarIntegridad();
            if (integridad.estaCorrupta) {
                console.error('🚨 ALERTA: Base de datos corrupta detectada');
            }
        } catch (error) {
            console.error('❌ Error en backup automático:', error);
        }
    });
    
    console.log('✅ Backup automático programado (diario a las 2:00 AM)');
}

// Crear ventana principal
function createMainWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            enableRemoteModule: true
        },
        icon: path.join(__dirname, '..', '..', 'assets', 'icon.ico')
    });

    mainWindow.loadFile('src/templates/main.html');
    // mainWindow.webContents.openDevTools(); // Solo para desarrollo
}

// =============================================
// HANDLERS PARA PRODUCTOS (TODOS LOS ORIGINALES)
// =============================================
ipcMain.handle('obtener-productos-paginados', async (event, pagina = 1, limite = 50) => {
    try {
        const result = await db.obtenerProductosPaginados(pagina, limite);
        return result;
    } catch (error) {
        console.error('Error obteniendo productos paginados:', error);
        return { success: false, message: error.message };
    }
});

ipcMain.handle('buscar-productos', async (event, termino) => {
    try {
        const result = await db.buscarProductos(termino);
        return result;
    } catch (error) {
        console.error('Error buscando productos:', error);
        return { success: false, message: error.message };
    }
});

ipcMain.handle('obtener-productos', async () => {
    try {
        const result = await db.obtenerProductos();
        return result;
    } catch (error) {
        console.error('Error obteniendo productos:', error);
        return { success: false, message: error.message };
    }
});

ipcMain.handle('crear-producto', async (event, producto) => {
    try {
        const result = await db.crearProducto(producto);
        return result;
    } catch (error) {
        console.error('Error creando producto:', error);
        return { success: false, message: error.message };
    }
});

ipcMain.handle('actualizar-producto', async (event, { id, producto }) => {
    try {
        const result = await db.actualizarProducto(id, producto);
        return result;
    } catch (error) {
        console.error('Error actualizando producto:', error);
        return { success: false, message: error.message };
    }
});

ipcMain.handle('eliminar-producto', async (event, id) => {
    try {
        const result = await db.eliminarProducto(id);
        return result;
    } catch (error) {
        console.error('Error eliminando producto:', error);
        return { success: false, message: error.message };
    }
});

ipcMain.handle('obtener-producto-por-id', async (event, id) => {
    try {
        const producto = await db.obtenerProductoPorId(id);
        return producto;
    } catch (error) {
        console.error('Error obteniendo producto:', error);
        return null;
    }
});

ipcMain.handle('importar-productos-masmente', async (event, productos) => {
    try {
        const result = await db.importarProductosMasmente(productos);
        return result;
    } catch (error) {
        console.error('Error importando productos:', error);
        return { success: false, message: error.message };
    }
});

// =============================================
// HANDLERS PARA CLIENTES (TODOS LOS ORIGINALES)
// =============================================
ipcMain.handle('obtener-clientes', async () => {
    try {
        console.log('📥 Solicitando lista de clientes...');
        const result = await db.obtenerClientes();
        return result;
    } catch (error){
        console.error('❌ Error obteniendo clientes:', error);
        return {success: false, message: error.message};
    }
});

ipcMain.handle('crear-cliente', async (event, clienteData) => {
    try {
        console.log('➕ Creando cliente con datos:', clienteData);
        const result = await db.crearCliente(clienteData);
        return result;
    } catch (error){
        console.error('❌ Error creando cliente:', error);
        return {success: false, message: error.message};
    }
});

ipcMain.handle('actualizar-cliente', async (event, id, clienteData) => {
    try {
        console.log('✏️ Actualizando cliente ID:', id, 'Datos:', clienteData);
        const result = await db.actualizarCliente(id, clienteData);
        return result;
    } catch (error){
        console.error('❌ Error actualizando cliente:', error);
        return {success: false, message: error.message};
    }
});

ipcMain.handle('eliminar-cliente', async (event, id) => {
    try {
        console.log('🗑️  Eliminando cliente ID:', id);
        const result = await db.eliminarCliente(id);
        return result;
    } catch (error){
        console.error('❌ Error eliminando cliente:', error);
        return {success: false, message: error.message};
    }
});

ipcMain.handle('buscar-clientes', async ( event, termino) => {
    try {
        console.log('🔍 Buscando clientes:', termino);
        const result = await db.buscarClientes(termino);
        return result;
    } catch (error){
        console.error('❌ Error buscando cliente:', error);
        return {success: false, message: error.message};
    }
});

ipcMain.handle('obtener-cliente-por-id', async ( event, id) => {
    try {
        console.log('🔍 Obteniendo cliente por ID:', id);
        const cliente = await db.obtenerClientePorId(id);
        return cliente;
    } catch (error){
        console.error('❌ Error obteniendo cliente por ID:', error);
        return null;
    }
});

// =============================================
// HANDLERS PARA COTIZACIONES (ACTUALIZADOS)
// =============================================
ipcMain.handle('obtener-productos-ordenados', async (event) => {
    try {
        console.log('📥 Solicitando productos ordenados...');
        const result = await db.obtenerProductosOrdenados();
        return result;
    } catch (error) {
        console.error('❌ Error obteniendo productos ordenados:', error);
        return { success: false, message: error.message };
    }
});

ipcMain.handle ('obtener-ultimo-numero-cotizacion', async (event) => {
    try{
        const result = await db.obtenerUltimoNumeroCotizacionConReinicio(); // Usa la nueva función con reinicio
        return result;
    } catch(error){
        console.error('Error obteniendo ultimo numero de cotización:', error);
        return {success: false, message: error.message};
    }
});

ipcMain.handle('guardar-cotizacion', async (event, cotizacionData) => {
    try {
        const result = await db.guardarCotizacion(cotizacionData);
        return result;
    } catch (error) {
        console.error('Error guardando cotización:', error);
        return { success: false, message: error.message };
    }
});

// 🔥 NUEVO: Guardar como borrador
ipcMain.handle('guardar-borrador-cotizacion', async (event, cotizacionData) => {
    try {
        const result = await db.guardarBorradorCotizacion(cotizacionData);
        return result;
    } catch (error) {
        console.error('Error guardando borrador:', error);
        return { success: false, message: error.message };
    }
});

// 🔥 NUEVO: Obtener cotizaciones guardadas
ipcMain.handle('obtener-cotizaciones-guardadas', async (event) => {
    try {
        const result = await db.obtenerCotizacionesGuardadas();
        return result;
    } catch (error) {
        console.error('Error obteniendo cotizaciones guardadas:', error);
        return { success: false, message: error.message };
    }
});

// 🔥 NUEVO: Cargar cotización por ID
ipcMain.handle('cargar-cotizacion-por-id', async (event, id) => {
    try {
        const result = await db.cargarCotizacionPorId(id);
        return result;
    } catch (error) {
        console.error('Error cargando cotización:', error);
        return { success: false, message: error.message };
    }
});

// 🔥 NUEVO: Actualizar cotización existente
ipcMain.handle('actualizar-cotizacion', async (event, id, cotizacionData) => {
    try {
        const result = await db.actualizarCotizacion(id, cotizacionData);
        return result;
    } catch (error) {
        console.error('Error actualizando cotización:', error);
        return { success: false, message: error.message };
    }
});

ipcMain.handle('generar-pdf-cotizacion', async (event, cotizacionData) => {
    try {
        // Si estamos en USB, guardar PDF en USB
        if (usbDetector && usbDetector.isRunningFromUSB) {
            const usbDataPath = usbDetector.getUSBDataPath();
            const pdfsDir = path.join(usbDataPath, 'pdfs');
            
            if (!require('fs').existsSync(pdfsDir)) {
                require('fs').mkdirSync(pdfsDir, { recursive: true });
            }
            
            cotizacionData.pdfOutputDir = pdfsDir;
        }
        
        const result = await db.generarPDFCotizacion(cotizacionData);
        return result;
    } catch (error) {
        console.error('Error generando PDF:', error);
        return { success: false, message: error.message };
    }
});

// =============================================
// HANDLERS PARA MANTENIMIENTO (TODOS LOS ORIGINALES + NUEVOS)
// =============================================
ipcMain.handle('hacer-backup-manual', async () => {
    try {
        const result = await db.hacerBackupAutomatico();
        return result;
    } catch (error) {
        console.error('Error haciendo backup manual:', error);
        return { success: false, message: error.message };
    }
});

ipcMain.handle('verificar-integridad', async () => {
    try {
        const result = await db.verificarIntegridad();
        return result;
    } catch (error) {
        console.error('Error verificando integridad:', error);
        return { success: false, message: error.message, estaCorrupta: true };
    }
});

ipcMain.handle('obtener-estadisticas-sistema', async () => {
    try {
        const result = await db.obtenerEstadisticasSistema();
        return result;
    } catch (error) {
        console.error('Error obteniendo estadísticas:', error);
        return { success: false, message: error.message };
    }
});

ipcMain.handle('optimizar-base-datos', async () => {
    try {
        const result = await db.optimizarBaseDatos();
        return result;
    } catch (error) {
        console.error('Error optimizando base de datos:', error);
        return { success: false, message: error.message };
    }
});

// =============================================
// HANDLERS ORIGINALES DE ARCHIVOS Y CERRAR
// =============================================
ipcMain.on('abrir-archivo', (event, filepath) => {
    try {
        shell.openPath(filepath);
        console.log(`📂 Abriendo archivo: ${filepath}`);
    } catch (error) {
        console.error('Error abriendo archivo:', error);
    }
});

ipcMain.on('abrir-carpeta-backups', () => {
    try {
        const path = require('path');
        const backupDir = path.join(__dirname, '..', '..', 'database_backups');
        
        const fs = require('fs');
        if (!fs.existsSync(backupDir)) {
            fs.mkdirSync(backupDir, { recursive: true });
        }
        
        shell.openPath(backupDir);
        console.log('📂 Carpeta de backups abierta');
    } catch (error) {
        console.error('Error abriendo carpeta de backups:', error);
    }
});

ipcMain.on('cerrar-aplicacion', () => {
    console.log('🔄 Cerrando aplicación...');
    
    const windows = BrowserWindow.getAllWindows();
    windows.forEach(window => {
        window.close();
    });
    
    setTimeout(() => {
        if (BrowserWindow.getAllWindows().length === 0) {
            console.log('✅ Aplicación cerrada');
            app.quit();
        }
    }, 1000);
});

ipcMain.on('cerrar-todo', () => {
    console.log('⏻ Cerrando aplicación inmediatamente');
    app.quit();
});

// =============================================
// HANDLERS NUEVOS PARA USB Y EXTRAS
// =============================================
ipcMain.handle('check-usb-status', async () => {
    if (!usbDetector) {
        return { connected: false, message: 'Detector no inicializado' };
    }
    
    const validation = usbDetector.validateUSB();
    return {
        connected: validation.valid,
        message: validation.message,
        driveLetter: usbDetector.usbDriveLetter,
        dataPath: usbDetector.getUSBDataPath()
    };
});

// Handler para obtener lista de backups
// Handler para obtener lista de backups - CORREGIDO
ipcMain.handle('get-backup-list', async () => {
    try {
        const fs = require('fs');
        const path = require('path');
        const { app } = require('electron');
        
        // ✅ Misma lógica que usar backup automático
        let backupDir;
        
        // Primero verificar si estamos en USB
        if (usbDetector && usbDetector.isRunningFromUSB) {
            backupDir = path.join(usbDetector.getUSBDataPath(), 'backups');
        } 
        // Si no está en USB, usar Documents
        else if (app.isPackaged) {
            backupDir = path.join(app.getPath('documents'), 'DistriEmbellecer_Backups');
        } 
        // Modo desarrollo
        else {
            backupDir = path.join(__dirname, '..', '..', 'backups');
        }
        
        console.log('📋 Buscando backups en:', backupDir);
        
        if (!fs.existsSync(backupDir)) {
            console.log('📂 Carpeta de backups no existe aún');
            return { success: true, backups: [] };
        }
        
        const files = fs.readdirSync(backupDir)
            .filter(f => f.startsWith('backup_') && f.endsWith('.db'))
            .map(f => {
                const filePath = path.join(backupDir, f);
                const stats = fs.statSync(filePath);
                return {
                    name: f,
                    path: filePath,
                    size: (stats.size / (1024 * 1024)).toFixed(2) + ' MB',
                    date: stats.mtime.toLocaleDateString('es-CO'),
                    timestamp: stats.mtime.getTime()
                };
            })
            .sort((a, b) => b.timestamp - a.timestamp);
        
        console.log(`📋 Encontrados ${files.length} backups`);
        
        return { success: true, backups: files };
        
    } catch (error) {
        console.error('❌ Error listando backups:', error);
        return { 
            success: false, 
            error: error.message,
            backups: []
        };
    }
});
// Handler para crear backup manual
ipcMain.handle('create-backup-now', async () => {
    try {
        console.log('📦 Iniciando backup manual...');
        
        // Ejecutar backup
        const result = await db.hacerBackupAutomatico();
        
        console.log('✅ Resultado del backup:', result);
        
        // Verificar que realmente se creó
        const fs = require('fs');
        if (result.path && fs.existsSync(result.path)) {
            console.log('✅ Backup verificado en:', result.path);
            return {
                success: true,
                filename: result.filename,
                path: result.path,
                size: result.size,
                folder: result.folder,
                message: `Backup creado: ${result.filename}`
            };
        } else {
            throw new Error('El backup no se pudo verificar');
        }
        
    } catch (error) {
        console.error('❌ Error creando backup:', error);
        return { 
            success: false, 
            error: error.message,
            message: 'Error creando backup: ' + error.message
        };
    }
});

// Handler para ejecutar tareas de mantenimiento
ipcMain.handle('run-maintenance-tasks', async () => {
    try {
        console.log('⚡ Ejecutando tareas de mantenimiento...');
        
        const optimizacion = await db.optimizarBaseDatos();
        
        const fs = require('fs');
        const path = require('path');
        let backupDir;
        
        if (usbDetector && usbDetector.isRunningFromUSB) {
            backupDir = path.join(usbDetector.getUSBDataPath(), 'backups');
        } else {
            backupDir = path.join(__dirname, '..', '..', 'database_backups');
        }
        
        if (fs.existsSync(backupDir)) {
            db.limpiarBackupsViejos(backupDir);
        }
        
        return {
            success: true,
            message: 'Tareas de mantenimiento completadas exitosamente',
            detalles: {
                optimizacion: optimizacion.success,
                backupsLimpiados: true
            }
        };
    } catch (error) {
        console.error('❌ Error en mantenimiento:', error);
        return { 
            success: false, 
            error: error.message 
        };
    }
});

// Handler para obtener reporte del sistema
ipcMain.handle('get-system-report', async () => {
    try {
        console.log('📊 Generando reporte del sistema...');
        
        const dbConnection = db.connect();
        const fs = require('fs');
        const path = require('path');
        
        // ✅ USAR MÉTODOS SÍNCRONOS DE better-sqlite3
        const stats = {
            productos: dbConnection.prepare("SELECT COUNT(*) as total FROM productos WHERE activo = 1").get().total || 0,
            clientes: dbConnection.prepare("SELECT COUNT(*) as total FROM clientes").get().total || 0,
            cotizaciones: dbConnection.prepare("SELECT COUNT(*) as total FROM cotizaciones").get().total || 0,
            cotizaciones_guardadas: dbConnection.prepare("SELECT COUNT(*) as total FROM cotizaciones_guardadas").get().total || 0
        };
        
        // Tamaño de la BD
        try {
            const dbStats = fs.statSync(db.dbPath);
            stats.dbSize = `${(dbStats.size / 1024 / 1024).toFixed(2)} MB`;
        } catch (e) {
            stats.dbSize = '0 MB';
        }
        
        // Verificar integridad
        const integridad = await db.verificarIntegridad();
        
        // Info de backups
        let backupInfo = {
            total: 0,
            ultimoBackup: 'Nunca'
        };
        
        let backupDir;
        if (usbDetector && usbDetector.isRunningFromUSB) {
            backupDir = path.join(usbDetector.getUSBDataPath(), 'backups');
        } else if (app.isPackaged) {
            backupDir = path.join(app.getPath('documents'), 'DistriEmbellecer_Backups');
        } else {
            backupDir = path.join(__dirname, '..', '..', 'backups');
        }
        
        if (fs.existsSync(backupDir)) {
            const files = fs.readdirSync(backupDir)
                .filter(f => f.startsWith('backup_') && f.endsWith('.db'));
            
            backupInfo.total = files.length;
            
            if (files.length > 0) {
                files.sort().reverse();
                const lastFile = files[0];
                backupInfo.ultimoBackup = lastFile
                    .replace('backup_', '')
                    .replace('.db', '')
                    .replace(/_/g, ' ');
            }
        }
        
        const reporte = {
            success: true,
            data: {
                database: {
                    productos: stats.productos,
                    clientes: stats.clientes,
                    cotizaciones: stats.cotizaciones,
                    cotizaciones_guardadas: stats.cotizaciones_guardadas,
                    size: stats.dbSize
                },
                maintenance: {
                    integrity: {
                        success: integridad.success,
                        status: integridad.integridad || 'unknown'
                    },
                    backups: backupInfo.total,
                    ultimoBackup: backupInfo.ultimoBackup
                },
                usb: {
                    connected: usbDetector ? usbDetector.isRunningFromUSB : false,
                    driveLetter: usbDetector ? usbDetector.usbDriveLetter : 'N/A',
                    dataPath: usbDetector ? usbDetector.getUSBDataPath() : 'Local'
                }
            }
        };
        
        console.log('✅ Reporte generado');
        return reporte;
        
    } catch (error) {
        console.error('❌ Error generando reporte:', error);
        return { 
            success: false, 
            error: error.message
        };
    }
});

// Handler para recuperar desde backup
ipcMain.handle('recover-from-backup', async (event, backupPath) => {
    try {
        console.log('🔄 Restaurando desde backup:', backupPath);
        
        const fs = require('fs');
        
        if (!fs.existsSync(backupPath)) {
            throw new Error('El archivo de backup no existe');
        }
        
        // Cerrar conexión actual
        if (db.db) {
            db.db.close();
            db.db = null;
        }
        
        // Copiar backup sobre la BD actual
        fs.copyFileSync(backupPath, db.dbPath);
        
        // Reconectar
        db.connect();
        
        console.log('✅ Base de datos restaurada exitosamente');
        return {
            success: true,
            message: 'Base de datos restaurada exitosamente'
        };
        
    } catch (error) {
        console.error('❌ Error restaurando backup:', error);
        
        try {
            db.connect();
        } catch (e) {
            console.error('Error reconectando:', e);
        }
        
        return { 
            success: false, 
            error: error.message 
        };
    }
});

// =============================================
// INICIALIZACIÓN DE LA APLICACIÓN
// =============================================
app.whenReady().then(async () => {
    try {
        // 🔧 Verificar USB
        if (!setupUSB()) {
            return;
        }
        
        // 📊 Inicializar base de datos
        db = new Database();
        db.dbPath = getDatabasePath(); // Usar ruta correcta (USB o local)
        
        const result = await db.initialize();
        console.log('📊 ' + result.message);

        // 📅 VERIFICAR INTEGRIDAD AL INICIAR
        console.log('🔍 Verificando integridad de la base de datos...');
        const integridad = await db.verificarIntegridad();
        console.log(integridad.message);
        
        if (integridad.estaCorrupta) {
            dialog.showErrorBox(
                'ALERTA - Base de Datos', 
                'Se detectó posible corrupción en la base de datos.\n\n' +
                'Recomendación: Restaurar desde el último backup.\n' +
                'Los backups se encuentran en: ' + (usbDetector ? usbDetector.getUSBDataPath() : 'database_backups/')
            );
        }

        // 🔄 PROGRAMAR BACKUP DIARIO
        programarBackupDiario();

        // ✅ MOSTRAR PANTALLA PRINCIPAL
        createMainWindow();

    } catch (error) {
        console.error('❌ Error iniciando la app:', error);
        dialog.showErrorBox('Error Crítico', 'No se pudo inicializar: ' + error.message);
        app.quit();
    }
});

// =============================================
// EVENTOS DE ELECTRON
// =============================================
app.on('window-all-closed', () => {
    if (db) {
        console.log('🔌 Cerrando conexión a la base de datos...');
        db.close();
    }
    if (process.platform !== 'darwin') {
        console.log('⏻ Cerrando aplicación...');
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
    }
});

// Manejar errores no capturados
process.on('uncaughtException', (error) => {
    console.error('❌ ERROR NO CAPTURADO:', error);
    dialog.showErrorBox('Error Inesperado', 
        'Ocurrió un error inesperado:\n\n' + error.message + 
        '\n\nLa aplicación se cerrará.'
    );
    app.quit();
});

// Manejar advertencias
process.on('warning', (warning) => {
    console.warn('⚠️ ADVERTENCIA:', warning);
});

// Handlers adicionales de tu código original
ipcMain.on('restart-app', () => {
    app.relaunch(); 
    app.exit(0);
});
ipcMain.handle('eliminar-cotizacion-guardada', async (event, id) => {
    try {
        console.log('🗑️  Eliminando cotización guardada ID:', id);
        const result = await db.eliminarCotizacionGuardada(id);
        return result;
    } catch (error) {
        console.error('❌ Error eliminando cotización guardada:', error);
        return { 
            success: false, 
            message: error.message 
        };
    }
});