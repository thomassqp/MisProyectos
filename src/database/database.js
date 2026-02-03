const BetterSqlite3 = require('better-sqlite3');
const path = require('path');
const crypto = require('crypto');

class Database {
    constructor() {
        const { app } = require('electron');
        const fs = require('fs');
        
        if (app.isPackaged) {
            this.dbPath = path.join(app.getPath('userData'), 'database.db');
        } else {
            const dbDir = path.join(__dirname, '..', '..');
            if (!fs.existsSync(dbDir)) {
                fs.mkdirSync(dbDir, { recursive: true });
            }
            this.dbPath = path.join(dbDir, 'database.db');
        }
        
        this.db = null;
        console.log('📂 Ruta de base de datos:', this.dbPath);
    }

    connect() {
        if (this.db) return this.db;
        
        const fs = require('fs');
        const path = require('path');
        
        const dbDir = path.dirname(this.dbPath);
        if (!fs.existsSync(dbDir)) {
            fs.mkdirSync(dbDir, { recursive: true });
        }
        
        try {
            this.db = new BetterSqlite3(this.dbPath);
            console.log('✅ Conectado a la base de datos');
            
            this.db.pragma('journal_mode = WAL');
            this.db.pragma('foreign_keys = ON');
            this.db.pragma('synchronous = NORMAL');
            
            return this.db;
        } catch (err) {
            console.error('❌ Error conectando a la base de datos:', err);
            throw err;
        }
    }

    initialize() {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                
                db.pragma('foreign_keys = ON');
                db.pragma('journal_mode = WAL');
                db.pragma('synchronous = NORMAL');

                // 1. TABLA USUARIOS
                db.exec(`CREATE TABLE IF NOT EXISTS usuarios (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    usuario TEXT UNIQUE NOT NULL,
                    password TEXT NOT NULL,
                    nombre_completo TEXT,
                    nivel_acceso INTEGER DEFAULT 1,
                    activo INTEGER DEFAULT 1,
                    fecha_creacion TEXT DEFAULT CURRENT_TIMESTAMP
                )`);

                // 2. TABLA PRODUCTOS
                db.exec(`CREATE TABLE IF NOT EXISTS productos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    sku TEXT UNIQUE NOT NULL,
                    marca TEXT NOT NULL,
                    nombre_producto TEXT NOT NULL,
                    tamaño TEXT,
                    descripcion TEXT,
                    categoria TEXT,
                    precio_venta REAL NOT NULL CHECK(precio_venta >= 0),
                    costo REAL CHECK(costo >= 0),
                    unidad TEXT DEFAULT 'UNIDAD',
                    activo INTEGER DEFAULT 1,
                    fecha_creacion TEXT DEFAULT CURRENT_TIMESTAMP,
                    fecha_actualizacion TEXT DEFAULT CURRENT_TIMESTAMP
                )`);

                // 3. TABLA CLIENTES 
                db.exec(`CREATE TABLE IF NOT EXISTS clientes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    codigo_cliente TEXT UNIQUE NOT NULL,
                    nombre_completo TEXT NOT NULL,
                    telefono TEXT,
                    fecha_creacion TEXT DEFAULT CURRENT_TIMESTAMP
                )`);

                // 4. TABLA COTIZACIONES
                db.exec(`CREATE TABLE IF NOT EXISTS cotizaciones (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    numero_cotizacion TEXT UNIQUE NOT NULL,
                    fecha TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    cliente_id INTEGER,
                    subtotal REAL DEFAULT 0,
                    descuentos REAL DEFAULT 0,
                    total REAL DEFAULT 0,
                    observaciones TEXT,
                    usuario_id INTEGER,
                    FOREIGN KEY (cliente_id) REFERENCES clientes(id),
                    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
                )`);

                // 5. TABLA COTIZACION_PRODUCTOS
                db.exec(`CREATE TABLE IF NOT EXISTS cotizacion_productos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    cotizacion_id INTEGER NOT NULL,
                    producto_id INTEGER NOT NULL,
                    cantidad REAL NOT NULL,
                    precio_unitario REAL NOT NULL,
                    descuento REAL DEFAULT 0,
                    subtotal REAL NOT NULL,
                    FOREIGN KEY (cotizacion_id) REFERENCES cotizaciones(id) ON DELETE CASCADE,
                    FOREIGN KEY (producto_id) REFERENCES productos(id)
                )`);

                // 6. TABLA COTIZACIONES_GUARDADAS
                db.exec(`CREATE TABLE IF NOT EXISTS cotizaciones_guardadas (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    numero_cotizacion TEXT NOT NULL,
                    fecha TEXT NOT NULL,
                    cliente_nombre TEXT,
                    cliente_telefono TEXT,
                    subtotal REAL DEFAULT 0,
                    total REAL DEFAULT 0,
                    estado TEXT DEFAULT 'BORRADOR',
                    datos_completos TEXT,
                    fecha_creacion TEXT DEFAULT CURRENT_TIMESTAMP,
                    fecha_actualizacion TEXT DEFAULT CURRENT_TIMESTAMP
                )`);

                // 7. TABLA SYSTEM_LOGS
                db.exec(`CREATE TABLE IF NOT EXISTS system_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
                    level TEXT NOT NULL,
                    module TEXT NOT NULL,
                    message TEXT NOT NULL,
                    details TEXT,
                    user_id INTEGER
                )`);

                // ÍNDICES PARA OPTIMIZAR 4,000 PRODUCTOS
                db.exec(`CREATE INDEX IF NOT EXISTS idx_productos_nombre ON productos(nombre_producto)`);
                db.exec(`CREATE INDEX IF NOT EXISTS idx_productos_marca ON productos(marca)`);
                db.exec(`CREATE INDEX IF NOT EXISTS idx_productos_categoria ON productos(categoria)`);
                db.exec(`CREATE INDEX IF NOT EXISTS idx_productos_sku ON productos(sku)`);
                db.exec(`CREATE INDEX IF NOT EXISTS idx_productos_activo ON productos(activo)`);
                db.exec(`CREATE INDEX IF NOT EXISTS idx_productos_busqueda ON productos(nombre_producto, marca, categoria, sku)`);
                db.exec(`CREATE INDEX IF NOT EXISTS idx_cotizaciones_guardadas_fecha ON cotizaciones_guardadas(fecha_creacion DESC)`);
                db.exec(`CREATE INDEX IF NOT EXISTS idx_cotizaciones_guardadas_estado ON cotizaciones_guardadas(estado)`);
                
                // Insertar usuario por defecto
                const row = db.prepare("SELECT COUNT(*) as count FROM usuarios").get();

                if (row.count === 0) {
                    const passwordHash = crypto.createHash('sha256').update('admin123').digest('hex');
                    
                    const stmt = db.prepare("INSERT INTO usuarios (usuario, password, nombre_completo, nivel_acceso) VALUES (?, ?, ?, ?)");
                    const info = stmt.run('admin', passwordHash, 'Administrador Principal', 3);
                    
                    console.log('✅ Usuario admin creado con ID:', info.lastInsertRowid);
                    console.log('📊 Base de datos optimizada para 4,000+ productos');
                }

                console.log('✅ Base de datos inicializada correctamente');
                resolve({ 
                    success: true, 
                    message: 'Base de datos optimizada para 4,000 productos' 
                });

            } catch (error) {
                console.error('❌ Error inicializando base de datos:', error);
                reject(error);
            }
        });
    }

    //  Obtener productos con paginación
    obtenerProductosPaginados(pagina = 1, limite = 50) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const offset = (pagina - 1) * limite;
                
                const stmt = db.prepare(`SELECT * FROM productos WHERE activo = 1 ORDER BY nombre_producto LIMIT ? OFFSET ?`);
                const rows = stmt.all(limite, offset);
                
                const countStmt = db.prepare("SELECT COUNT(*) as total FROM productos WHERE activo = 1");
                const countRow = countStmt.get();
                
                resolve({
                    success: true,
                    data: {
                        productos: rows,
                        paginacion: {
                            paginaActual: pagina,
                            totalPaginas: Math.ceil(countRow.total / limite),
                            totalProductos: countRow.total,
                            limitePorPagina: limite
                        }
                    }
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    //  Búsqueda con límite para 4,000 productos
    buscarProductos(termino, limite = 200) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();  
                const searchTerm = `%${termino}%`;
                
                const stmt = db.prepare(`SELECT * FROM productos 
                    WHERE (sku LIKE ? OR nombre_producto LIKE ? OR marca LIKE ? OR categoria LIKE ?) 
                    AND activo = 1 
                    ORDER BY nombre_producto 
                    LIMIT ?`);
                const rows = stmt.all(searchTerm, searchTerm, searchTerm, searchTerm, limite);
                
                resolve({
                    success: true,
                    data: rows
                });
            } catch(error) {
                reject(error);
            }
        });
    }

    //  Importación masiva para 4,000 productos
    importarProductosMasivamente(productos) {
        return new Promise(async (resolve, reject) => {
            try {
                const db = this.connect();
                
                const insertStmt = db.prepare(`INSERT INTO productos 
                    (sku, marca, nombre_producto, tamaño, descripcion, categoria, precio_venta, costo, unidad) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
                
                let productosImportados = 0;
                let errores = [];
                
                const transaction = db.transaction((productos) => {
                    for (let i = 0; i < productos.length; i++) {
                        try {
                            const producto = productos[i];
                            const sku = this.generarSKUSync();
                            
                            insertStmt.run(
                                sku, 
                                producto.marca || '', 
                                producto.nombre_producto || '', 
                                producto.tamaño || '',
                                producto.descripcion || '', 
                                producto.categoria || '',
                                producto.precio_venta || 0,
                                producto.costo || null,
                                producto.unidad || 'UNIDAD'
                            );
                            
                            productosImportados++;
                        } catch (error) {
                            errores.push({ 
                                indice: i, 
                                producto: productos[i],
                                error: error.message 
                            });
                        }
                    }
                });
                
                transaction(productos);
                
                resolve({
                    success: true,
                    productosImportados: productosImportados,
                    totalIntentados: productos.length,
                    errores: errores,
                    message: `Importación completada: ${productosImportados}/${productos.length} productos importados`
                });
                
            } catch (error) {
                reject(error);
            }
        });
    }

    //  Generar SKU con 4 dígitos para 4,000+ productos
    generarSKU() {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const row = db.prepare("SELECT MAX(id) as maxId FROM productos").get();

                let nextId = 1;
                if (row && row.maxId) {
                    nextId = row.maxId + 1;
                }

                const sku = `PROD-${nextId.toString().padStart(4, '0')}`;
                resolve(sku);
            } catch (error) {
                reject(error);
            }
        });
    }

    // Versión síncrona de generarSKU para transacciones
    generarSKUSync() {
        const db = this.connect();
        const row = db.prepare("SELECT MAX(id) as maxId FROM productos").get();
        let nextId = 1;
        if (row && row.maxId) {
            nextId = row.maxId + 1;
        }
        return `PROD-${nextId.toString().padStart(4, '0')}`;
    }

    // Método para autenticar usuario
    autenticarUsuario(usuario, password) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const passwordHash = crypto.createHash('sha256').update(password).digest('hex');

                const stmt = db.prepare("SELECT id, usuario, nombre_completo, nivel_acceso FROM usuarios WHERE usuario = ? AND password = ? AND activo = 1");
                const row = stmt.get(usuario, passwordHash);

                if (row) {
                    console.log('Usuario autenticado:', row.usuario);
                    resolve({
                        success: true,
                        usuario: row
                    });
                } else {
                    console.log('Autentificación fallida para el usuario:', usuario);
                    resolve({
                        success: false,
                        message: 'Usuario o contraseña incorrectos'
                    });
                }
            } catch (error) {
                console.error('Error de autentificación:', error);
                reject(error);
            }
        });
    }

    // Método para CREAR productos
    crearProducto(producto) {
        return new Promise(async (resolve, reject) => {
            try {
                const db = this.connect();
                const { marca, nombre_producto, tamaño, descripcion, categoria, precio_venta, costo, unidad } = producto;
                
                // Generar SKU automáticamente
                const sku = await this.generarSKU();
                
                const stmt = db.prepare(`INSERT INTO productos 
                    (sku, marca, nombre_producto, tamaño, descripcion, categoria, precio_venta, costo, unidad) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
                const info = stmt.run(sku, marca, nombre_producto, tamaño, descripcion, categoria, precio_venta, costo, unidad);
                
                resolve({ 
                    success: true, 
                    id: info.lastInsertRowid,
                    sku: sku,
                    message: `Producto creado correctamente. SKU: ${sku}`
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    // Método para ACTUALIZAR productos
    actualizarProducto(id, producto) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const { marca, nombre_producto, tamaño, descripcion, categoria, precio_venta, costo, unidad } = producto;

                const stmt = db.prepare(`UPDATE productos SET
                    marca = ?, nombre_producto = ?, tamaño = ?, descripcion = ?,
                    categoria = ?, precio_venta = ?, costo = ?, unidad = ?, fecha_actualizacion = CURRENT_TIMESTAMP 
                    WHERE id = ?`);
                stmt.run(marca, nombre_producto, tamaño, descripcion, categoria, precio_venta, costo, unidad, id);
                
                resolve({
                    success: true,
                    message: 'Producto actualizado correctamente'
                });
            } catch(error) {
                reject(error);
            }
        });
    }

    // Método para ELIMINAR productos
    eliminarProducto(id) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const stmt = db.prepare("UPDATE productos SET activo = 0 WHERE id = ?");
                stmt.run(id);
                resolve({
                    success: true,
                    message: 'Producto eliminado correctamente'
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    //  Obtener todos los productos (para búsquedas pequeñas)
    obtenerProductos() {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const stmt = db.prepare(`SELECT * FROM productos WHERE activo = 1 ORDER BY nombre_producto LIMIT 1000`);
                const rows = stmt.all();
                resolve({
                    success: true,
                    data: rows
                });
            } catch(error) {
                reject(error);
            }
        });
    }

    // Método para OBTENER producto por ID 
    obtenerProductoPorId(id) {  
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const stmt = db.prepare("SELECT * FROM productos WHERE id = ?");
                const row = stmt.get(id);
                resolve(row);
            } catch(error) {  
                reject(error);
            }
        });
    }

    // Método para cerrar la conexión
    close() {
        if (this.db) {
            this.db.close();
            console.log('Conexión a la base de datos cerrada');
            this.db = null;
        }
    }

    // Método para hacer backup de la db
    backup(backupPath = null) {
        return new Promise((resolve, reject) => {
            try {
                const fs = require('fs');
                
                if (!backupPath) {
                    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
                    backupPath = path.join(__dirname, '..', '..', 'backups', `backup_${timestamp}.db`);
                }

                const backupDir = path.dirname(backupPath);
                if (!fs.existsSync(backupDir)) {
                    fs.mkdirSync(backupDir, { recursive: true });
                }

                // Cerrar conexión temporalmente
                let wasConnected = false;
                if (this.db) {
                    wasConnected = true;
                    this.db.close();
                    this.db = null;
                }

                // Copiar archivo
                fs.copyFileSync(this.dbPath, backupPath);

                // Reconectar
                if (wasConnected) {
                    this.connect();
                }

                resolve({ success: true, path: backupPath });
            } catch (error) {
                reject(error);
            }
        });
    }

    // Crear cliente
    crearCliente(clienteData) {
        return new Promise(async (resolve, reject) => {
            try {
                const db = this.connect();
                const { nombre_completo, telefono } = clienteData;

                // Generar el código automático
                const codigo_cliente = await this.generarCodigoCliente();

                const stmt = db.prepare(`INSERT INTO clientes (codigo_cliente, nombre_completo, telefono) VALUES (?, ?, ?)`);
                const info = stmt.run(codigo_cliente, nombre_completo, telefono);
                
                resolve({
                    success: true,
                    id: info.lastInsertRowid,
                    codigo_cliente: codigo_cliente,
                    message: `Cliente creado correctamente. Código: ${codigo_cliente}`
                });
            } catch(error) {
                reject(error);
            }
        });
    }

    //  Actualizar cliente
    actualizarCliente(id, clienteData) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const { nombre_completo, telefono } = clienteData;

                const stmt = db.prepare(`UPDATE clientes SET nombre_completo = ?, telefono = ? WHERE id = ?`);
                stmt.run(nombre_completo, telefono, id);
                
                resolve({
                    success: true,
                    message: 'Cliente actualizado correctamente'
                });
            } catch(error) {
                reject(error);
            }
        });
    }

    //  Generar código de cliente automático
    generarCodigoCliente() {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const row = db.prepare("SELECT MAX(id) as maxId FROM clientes").get();

                let nextId = 1;
                if (row && row.maxId) {
                    nextId = row.maxId + 1;
                }

                const codigo = `CLI-${nextId.toString().padStart(4, '0')}`;
                resolve(codigo);
            } catch (error) {
                reject(error);
            }
        });
    }

    //  Obtener todos los clientes 
    obtenerClientes() {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const stmt = db.prepare(`SELECT id, codigo_cliente, nombre_completo, telefono, fecha_creacion FROM clientes ORDER BY nombre_completo`);
                const rows = stmt.all();
                resolve({
                    success: true,
                    data: rows
                });
            } catch(error) {
                reject(error);
            }
        });
    }

    //  Buscar clientes por nombre o código
    buscarClientes(termino) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const searchTerm = `%${termino}%`;

                const stmt = db.prepare(`SELECT id, codigo_cliente, nombre_completo, telefono 
                    FROM clientes 
                    WHERE (codigo_cliente LIKE ? OR nombre_completo LIKE ?)
                    ORDER BY nombre_completo 
                    LIMIT 50`);
                const rows = stmt.all(searchTerm, searchTerm);
                
                resolve({
                    success: true, 
                    data: rows
                });
            } catch(error) {
                reject(error);
            }
        });
    }

    //  Eliminar cliente
    eliminarCliente(id) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const stmt = db.prepare("DELETE FROM clientes WHERE id = ?");
                stmt.run(id);
                resolve({
                    success: true,
                    message: 'Cliente eliminado correctamente'
                });
            } catch(error) {
                reject(error);
            }
        });
    }

    // Obtener cliente por ID
    obtenerClientePorId(id) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const stmt = db.prepare(`SELECT id, codigo_cliente, nombre_completo, telefono, fecha_creacion FROM clientes WHERE id = ?`);
                const row = stmt.get(id);
                resolve(row);
            } catch(error) {
                reject(error);
            }
        });
    }

    //Obtener productos ordenados alfabéticamente
    obtenerProductosOrdenados(){
        return new Promise((resolve, reject)=>{
            try{
                const db = this.connect();
                const stmt = db.prepare(`SELECT id, sku, marca, nombre_producto, tamaño, precio_venta, categoria, unidad 
                    FROM productos 
                    WHERE activo = 1 
                    ORDER BY nombre_producto ASC
                    LIMIT 1000`);
                const rows = stmt.all();
                resolve({
                    success: true,
                    data: rows
                });
            } catch (error){
                reject(error);
            }
        });
    }

    //Obtener last numero de cotizacion
    obtenerUltimoNumeroCotizacion(){
        return new Promise((resolve, reject)=>{
            try{
                const db = this.connect();
                const stmt = db.prepare(`SELECT MAX(numero_cotizacion) as ultimo FROM cotizaciones`);
                const row = stmt.get();
                
                let siguienteNumero = 'COT-0001';
                if (row && row.ultimo){
                    const match = row.ultimo.match(/COT-(\d+)/);
                    if(match){
                        const ultimoNumero = parseInt(match[1]);
                        siguienteNumero = `COT-${(ultimoNumero + 1).toString().padStart(4, '0')}`;                          
                    }
                }

                resolve({
                    success: true,
                    data: siguienteNumero
                });
            } catch(error){
                reject(error);
            }
        });
    }

    //Guardar Cotizacion
    guardarCotizacion(cotizacionData) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                
                // Extraer información del cliente
                const clienteTexto = cotizacionData.cliente;
                
                const transaction = db.transaction(() => {
                    // Guardar la cotización principal
                    const stmt = db.prepare(`INSERT INTO cotizaciones (
                        numero_cotizacion, fecha, cliente_id, 
                        subtotal, descuentos, total, observaciones, usuario_id
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
                    
                    const info = stmt.run(
                        cotizacionData.numero,
                        cotizacionData.fecha || new Date().toISOString(),
                        null, // cliente_id por ahora null
                        cotizacionData.subtotal || 0,
                        0, // descuentos
                        cotizacionData.total || 0,
                        JSON.stringify({
                            validez: cotizacionData.validez,
                            condiciones_pago: cotizacionData.condiciones_pago,
                            cliente_nombre: clienteTexto
                        }),
                        1 // Usuario ID por defecto (admin)
                    );

                    const cotizacionId = info.lastInsertRowid;

                    // Guardar cada producto de la cotización
                    if (cotizacionData.items && cotizacionData.items.length > 0) {
                        const itemStmt = db.prepare(`INSERT INTO cotizacion_productos (
                            cotizacion_id, producto_id, cantidad, 
                            precio_unitario, descuento, subtotal
                        ) VALUES (?, ?, ?, ?, ?, ?)`);

                        cotizacionData.items.forEach((item) => {
                            itemStmt.run(
                                cotizacionId,
                                item.id,
                                item.cantidad,
                                item.precio_unitario,
                                0, // descuento
                                item.subtotal
                            );
                        });
                    }

                    return cotizacionId;
                });

                const cotizacionId = transaction();

                resolve({
                    success: true,
                    id: cotizacionId,
                    message: `Cotización ${cotizacionData.numero} guardada con ${cotizacionData.items ? cotizacionData.items.length : 0} productos`
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    //  Generar PDF de cotizacion
    generarPDFCotizacion(cotizacionData) {
        return new Promise((resolve, reject) => {
            try {
                const { BrowserWindow } = require('electron');
                const fs = require('fs');
                const path = require('path');
                const { app } = require('electron');
                
                const win = new BrowserWindow({
                    show: false,
                    webPreferences: {
                        nodeIntegration: true,
                        contextIsolation: false
                    }
                });

                const html = this.generarHTMLCotizacion(cotizacionData);
                win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
                
                win.webContents.on('did-finish-load', async () => {
                    try {
                        let pdfsDir;
                        if (cotizacionData.pdfOutputDir) {
                            pdfsDir = cotizacionData.pdfOutputDir; // Ruta USB si está disponible
                        } else {
                            pdfsDir = path.join(__dirname, '..', '..', 'pdfs');
                        }
                        
                        if (!fs.existsSync(pdfsDir)) {
                            fs.mkdirSync(pdfsDir, { recursive: true });
                        }

                        const timestamp = new Date().toLocaleDateString('es-CO').replace(/\//g, '-');
                        const filename = `${cotizacionData.numero}_${timestamp}.pdf`;
                        const filepath = path.join(pdfsDir, filename);

                        const pdfOptions = {
                            marginsType: 0,
                            printBackground: true,
                            printSelectionOnly: false,
                            landscape: false,
                            pageSize: 'Letter',
                            scaleFactor: 100
                        };

                        const data = await win.webContents.printToPDF(pdfOptions);
                        const buffer = Buffer.from(data);
                        fs.writeFileSync(filepath, buffer);
                        
                        win.close();
                        
                        resolve({
                            success: true,
                            path: filepath,
                            filename: filename,
                            folder: pdfsDir,
                            message: `PDF guardado en: ${filepath}`
                        });
                        
                    } catch (error) {
                        win.close();
                        reject(error);
                    }
                });

            } catch (error) {
                reject(error);
            }
        });
    }

    //  BACKUP Y MANTENIMIENTO
    hacerBackupAutomatico() {
        return new Promise((resolve, reject) => {
            try {
                const fs = require('fs');
                const path = require('path');
                const { app } = require('electron');
                
                let backupDir;
                
                if (app.isPackaged) {
                    backupDir = path.join(app.getPath('documents'), 'DistriEmbellecer_Backups');
                } else {
                    backupDir = path.join(__dirname, '..', '..', 'backups');
                }
                
                console.log('📂 Carpeta de backups:', backupDir);
                
                if (!fs.existsSync(backupDir)) {
                    fs.mkdirSync(backupDir, { recursive: true });
                    console.log('✅ Carpeta de backups creada');
                }
                
                const now = new Date();
                const fecha = now.toLocaleDateString('es-CO').replace(/\//g, '-');
                const hora = now.toLocaleTimeString('es-CO', { hour12: false }).replace(/:/g, '-');
                const backupName = `backup_${fecha}_${hora}.db`;
                const backupPath = path.join(backupDir, backupName);
                
                console.log('📦 Creando backup:', backupName);
                
                if (!fs.existsSync(this.dbPath)) {
                    throw new Error('Base de datos no encontrada en: ' + this.dbPath);
                }
                
                let wasConnected = false;
                if (this.db) {
                    wasConnected = true;
                    this.db.close();
                    this.db = null;
                    console.log('🔌 Conexión cerrada temporalmente');
                }
                
                fs.copyFileSync(this.dbPath, backupPath);
                console.log('✅ Archivo copiado exitosamente');
                
                if (wasConnected) {
                    this.connect();
                    console.log('🔌 Conexión restaurada');
                }
                
                if (!fs.existsSync(backupPath)) {
                    throw new Error('El backup no se creó correctamente');
                }
                
                const stats = fs.statSync(backupPath);
                const sizeInMB = (stats.size / 1024 / 1024).toFixed(2);
                
                console.log(`✅ Backup creado: ${backupName} (${sizeInMB} MB)`);
                
                this.limpiarBackupsViejos(backupDir);
                
                resolve({
                    success: true,
                    path: backupPath,
                    filename: backupName,
                    size: `${sizeInMB} MB`,
                    folder: backupDir,
                    message: `Backup creado exitosamente: ${backupName}`
                });
                
            } catch (error) {
                console.error('❌ Error en backup:', error);
                
                if (!this.db) {
                    try {
                        this.connect();
                    } catch (e) {
                        console.error('Error reconectando:', e);
                    }
                }
                
                reject(error);
            }
        });
    }

    // Limpiar backups viejos
    limpiarBackupsViejos(backupDir) {
        try {
            const fs = require('fs');
            const path = require('path');
            
            const files = fs.readdirSync(backupDir);
            const now = new Date();
            const limiteDias = 30;
            
            files.forEach(file => {
                if (file.startsWith('backup_') && file.endsWith('.db')) {
                    const filePath = path.join(backupDir, file);
                    const stats = fs.statSync(filePath);
                    const diasViejo = (now - stats.mtime) / (1000 * 60 * 60 * 24);
                    
                    if (diasViejo > limiteDias) {
                        fs.unlinkSync(filePath);
                        console.log(`🗑️  Backup eliminado (${Math.floor(diasViejo)} días): ${file}`);
                    }
                }
            });
        } catch (error) {
            console.error('Error limpiando backups:', error);
        }
    }

    // Verificar integridad de la base de datos
    verificarIntegridad() {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const row = db.pragma('integrity_check', { simple: true });
                const estaCorrupta = row !== 'ok';
                resolve({
                    success: !estaCorrupta,
                    integridad: row,
                    estaCorrupta: estaCorrupta,
                    message: estaCorrupta ? '❌ Base de datos corrupta' : '✅ Base de datos íntegra'
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    // Obtener estadísticas del sistema
    obtenerEstadisticasSistema() {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const fs = require('fs');
                const path = require('path');
                
                const resultados = {};
                
                resultados.productos = db.prepare("SELECT COUNT(*) as total FROM productos WHERE activo = 1").get().total;
                resultados.clientes = db.prepare("SELECT COUNT(*) as total FROM clientes").get().total;
                resultados.cotizaciones = db.prepare("SELECT COUNT(*) as total FROM cotizaciones").get().total;
                
                try {
                    const stats = fs.statSync(this.dbPath);
                    resultados.dbSize = `${(stats.size / 1024 / 1024).toFixed(2)} MB`;
                } catch (e) {
                    resultados.dbSize = 'N/A';
                }
                
                try {
                    const { app } = require('electron');
                    const backupDir = path.join(app.getPath('documents'), 'DistriEmbellecer_Backups');
                    if (fs.existsSync(backupDir)) {
                        const files = fs.readdirSync(backupDir).filter(f => f.startsWith('backup_') && f.endsWith('.db'));
                        resultados.backups = files.length;
                        
                        if (files.length > 0) {
                            files.sort().reverse();
                            const lastFile = files[0];
                            resultados.ultimoBackup = lastFile.replace('backup_', '').replace('.db', '').replace(/_/g, ' ');
                        }
                    } else {
                        resultados.backups = 0;
                    }
                } catch (e) {
                    resultados.backups = 0;
                }
                
                const integridad = db.pragma('integrity_check', { simple: true });
                resultados.integridad = integridad === 'ok' ? '✅ Íntegra' : '❌ Corrupta';
                
                resolve({
                    success: true,
                    data: resultados
                });
                
            } catch (error) {
                reject(error);
            }
        });
    }

    // Optimizar base de datos (ejecutar mensualmente)
    optimizarBaseDatos() {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                
                db.pragma('analysis_limit=1000');
                db.pragma('optimize');
                
                console.log('✅ Base de datos optimizada');
                resolve({
                    success: true,
                    message: 'Base de datos optimizada exitosamente'
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    // Función auxiliar para convertir números a palabras (para PDF)
    convertirMenor(num) {
        const centenas = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 
                         'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];
        const decenas = ['', 'DIEZ', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 
                        'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
        const unidades = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
        const especiales = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 
                           'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE'];
        
        if (num === 100) return 'CIEN';
        
        let resultado = '';
        const c = Math.floor(num / 100);
        const d = Math.floor((num % 100) / 10);
        const u = num % 10;
        
        if (c > 0) {
            resultado += centenas[c] + ' ';
        }
        
        if (d === 1) {
            resultado += especiales[u] + ' ';
        } else if (d > 1) {
            resultado += decenas[d];
            if (u > 0) {
                resultado += ' Y ' + unidades[u];
            }
            resultado += ' ';
        } else if (u > 0) {
            resultado += unidades[u] + ' ';
        }
        
        return resultado.trim();
    }

    obtenerLogsSistema(limit = 50) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                
                db.exec(`CREATE TABLE IF NOT EXISTS system_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
                    level TEXT NOT NULL,
                    module TEXT NOT NULL,
                    message TEXT NOT NULL,
                    details TEXT,
                    user_id INTEGER
                )`);
                
                const stmt = db.prepare(`SELECT * FROM system_logs ORDER BY timestamp DESC LIMIT ?`);
                const rows = stmt.all(limit);
                
                resolve({
                    success: true,
                    data: rows
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    // Guardar cotización como borrador
    guardarBorradorCotizacion(cotizacionData) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const { numero, fecha, cliente, items, subtotal, total, estado } = cotizacionData;

                const transaction = db.transaction(() => {
                    const stmt = db.prepare(`INSERT INTO cotizaciones_guardadas (
                        numero_cotizacion, fecha, cliente_nombre, 
                        subtotal, total, estado, datos_completos
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)`);
                    
                    const info = stmt.run(
                        numero,
                        fecha,
                        cliente,
                        subtotal,
                        total,
                        estado || 'BORRADOR',
                        JSON.stringify({
                            items: items,
                            metadata: {
                                fecha_guardado: new Date().toISOString(),
                                version: '1.0'
                            }
                        })
                    );

                    return info.lastInsertRowid;
                });

                const cotizacionId = transaction();

                resolve({
                    success: true,
                    id: cotizacionId,
                    message: `Cotización ${numero} guardada como ${estado || 'BORRADOR'}`
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    // Crear tabla para cotizaciones guardadas si no existe
    crearTablaCotizacionesGuardadas() {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                db.exec(`CREATE TABLE IF NOT EXISTS cotizaciones_guardadas (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    numero_cotizacion TEXT NOT NULL,
                    fecha TEXT NOT NULL,
                    cliente_nombre TEXT,
                    cliente_telefono TEXT,
                    subtotal REAL DEFAULT 0,
                    total REAL DEFAULT 0,
                    estado TEXT DEFAULT 'BORRADOR',
                    datos_completos TEXT,
                    fecha_creacion TEXT DEFAULT CURRENT_TIMESTAMP,
                    fecha_actualizacion TEXT DEFAULT CURRENT_TIMESTAMP
                )`);
                resolve(true);
            } catch (error) {
                reject(error);
            }
        });
    }

    // Obtener cotizaciones guardadas
    obtenerCotizacionesGuardadas() {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                
                this.crearTablaCotizacionesGuardadas().then(() => {
                    const stmt = db.prepare(`SELECT id, numero_cotizacion, fecha, cliente_nombre, 
                        cliente_telefono, subtotal, total, estado, 
                        fecha_creacion, fecha_actualizacion, datos_completos
                        FROM cotizaciones_guardadas 
                        ORDER BY fecha_creacion DESC 
                        LIMIT 100`);
                    const rows = stmt.all();
                    
                    const cotizacionesProcesadas = rows.map(row => {
                        let totalItems = 0;
                        try {
                            const datos = JSON.parse(row.datos_completos);
                            if (datos && datos.items) {
                                totalItems = datos.items.length;
                            }
                        } catch (e) {
                            console.error('Error parseando datos:', e);
                        }
                        
                        return {
                            ...row,
                            total_items: totalItems
                        };
                    });
                    
                    resolve({
                        success: true,
                        data: cotizacionesProcesadas
                    });
                }).catch(error => reject(error));
            } catch (error) {
                reject(error);
            }
        });
    }

    // Cargar cotización por ID
    cargarCotizacionPorId(id) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const stmt = db.prepare(`SELECT * FROM cotizaciones_guardadas WHERE id = ?`);
                const row = stmt.get(id);
                
                if (!row) {
                    resolve({ 
                        success: false, 
                        message: 'Cotización no encontrada' 
                    });
                } else {
                    try {
                        const datosCompletos = JSON.parse(row.datos_completos);
                        const items = datosCompletos.items || [];
                        
                        this.obtenerInformacionProductos(items).then(productosInfo => {
                            const itemsCompletos = items.map(item => {
                                const productoInfo = productosInfo.find(p => p.id === item.id);
                                return {
                                    ...item,
                                    sku: productoInfo ? productoInfo.sku : 'N/A',
                                    nombre_producto: productoInfo ? productoInfo.nombre_producto : item.nombre
                                };
                            });
                            
                            resolve({
                                success: true,
                                data: {
                                    ...row,
                                    items: itemsCompletos,
                                    datos_completos: undefined
                                }
                            });
                        }).catch(error => reject(error));
                    } catch (parseError) {
                        resolve({
                            success: false,
                            message: 'Error parseando datos de la cotización'
                        });
                    }
                }
            } catch (error) {
                reject(error);
            }
        });
    }

    // Obtener información de productos por IDs
    obtenerInformacionProductos(items) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const ids = items.map(item => item.id);
                
                if (ids.length === 0) {
                    resolve([]);
                    return;
                }
                
                const placeholders = ids.map(() => '?').join(',');
                const stmt = db.prepare(`SELECT id, sku, nombre_producto, precio_venta FROM productos WHERE id IN (${placeholders})`);
                const rows = stmt.all(...ids);
                resolve(rows);
            } catch (error) {
                reject(error);
            }
        });
    }

    // Actualizar cotización existente
    actualizarCotizacion(id, cotizacionData) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const { items, subtotal, total, estado } = cotizacionData;
                
                const stmt = db.prepare(`UPDATE cotizaciones_guardadas SET
                    datos_completos = ?,
                    subtotal = ?,
                    total = ?,
                    estado = ?,
                    fecha_actualizacion = CURRENT_TIMESTAMP
                    WHERE id = ?`);
                
                stmt.run(
                    JSON.stringify({
                        items: items,
                        metadata: {
                            fecha_actualizacion: new Date().toISOString(),
                            version: '1.0'
                        }
                    }),
                    subtotal,
                    total,
                    estado || 'BORRADOR',
                    id
                );
                
                resolve({
                    success: true,
                    message: 'Cotización actualizada correctamente'
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    // Método para numeración con reinicio (máx 100)
    obtenerUltimoNumeroCotizacionConReinicio() {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                
                const stmt = db.prepare(`SELECT MAX(numero_cotizacion) as ultimo FROM cotizaciones`);
                const row = stmt.get();
                
                let siguienteNumero = 'COT-0001';
                
                if (row && row.ultimo) {
                    const match = row.ultimo.match(/COT-(\d+)/);
                    if (match) {
                        const ultimoNumero = parseInt(match[1]);
                        
                        if (ultimoNumero >= 100) {
                            siguienteNumero = 'COT-0001';
                        } else {
                            siguienteNumero = `COT-${(ultimoNumero + 1).toString().padStart(4, '0')}`;
                        }
                    }
                }
                
                resolve({
                    success: true,
                    data: siguienteNumero
                });
            } catch(error) {
                reject(error);
            }
        });
    }

    eliminarCotizacionGuardada(id) {
        return new Promise((resolve, reject) => {
            try {
                const db = this.connect();
                const stmt = db.prepare("DELETE FROM cotizaciones_guardadas WHERE id = ?");
                stmt.run(id);
                resolve({
                    success: true,
                    message: 'Cotización eliminada correctamente'
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    generarHTMLCotizacion(cotizacionData) {
    const formatCurrency = (amount) => {
        return new Intl.NumberFormat('es-CO', {
            style: 'currency',
            currency: 'COP',
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        }).format(amount);
    };

    const formatearFechaCorrecta = (fechaInput) => {
        try {
            let fecha;
            
            if (typeof fechaInput === 'string') {
                const fechaLimpia = fechaInput.split(' ')[0];
                const partes = fechaLimpia.split('/');
                
                if (partes.length === 3) {
                    const dia = parseInt(partes[0]);
                    const mes = parseInt(partes[1]) - 1;
                    const año = parseInt(partes[2]);
                    
                    if (!isNaN(dia) && !isNaN(mes) && !isNaN(año)) {
                        fecha = new Date(año, mes, dia);
                    } else {
                        fecha = new Date();
                    }
                } else {
                    fecha = new Date();
                }
            } else {
                fecha = new Date(fechaInput);
            }
            
            const dia = fecha.getDate();
            const meses = [
                'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
                'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
            ];
            const mesNombre = meses[fecha.getMonth()];
            const año = fecha.getFullYear();
            
            return `${dia} DE ${mesNombre.toUpperCase()} DE ${año}`;
            
        } catch (error) {
            const hoy = new Date();
            const dia = hoy.getDate();
            const meses = [
                'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
                'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
            ];
            const mesNombre = meses[hoy.getMonth()];
            const año = hoy.getFullYear();
            
            return `${dia} DE ${mesNombre.toUpperCase()} DE ${año}`;
        }
    };


const limpiarNombreCliente = (nombreCompleto) => {
    if (!nombreCompleto) return 'N/A';
    
    // Eliminar TODO lo que esté entre paréntesis (CLI-XXXX)
    let limpio = nombreCompleto.replace(/\s*\([^)]*\)\s*/g, '');
    
    // Eliminar código CLI- al inicio seguido de guion o espacio
    limpio = limpio.replace(/^CLI-\d+\s*[-–—:]\s*/i, '');
    limpio = limpio.replace(/^CLI-\d+\s+/i, '');
    
    // Eliminar código CLI- al final
    limpio = limpio.replace(/\s*[-–—:]\s*CLI-\d+$/i, '');
    limpio = limpio.replace(/\s+CLI-\d+$/i, '');
    
    // Eliminar código CLI- en medio
    limpio = limpio.replace(/\s*[-–—]\s*CLI-\d+\s*[-–—]\s*/gi, ' ');
    
    // Limpiar espacios múltiples
    limpio = limpio.replace(/\s+/g, ' ').trim();
    
    return limpio || 'N/A';
};

    const fechaFormateada = formatearFechaCorrecta(cotizacionData.fecha);
    const nombreClienteLimpio = limpiarNombreCliente(cotizacionData.cliente);

    return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>Cotización ${cotizacionData.numero}</title>
            <style>
                @page { 
                    margin: 20mm 15mm;
                    size: letter;
                }
                body { 
                    font-family: 'Arial', sans-serif; 
                    margin: 0; 
                    padding: 20mm 15mm;
                    font-size: 14px;
                    color: #000;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                .header { 
                    text-align: center; 
                    margin-bottom: 20px; 
                    padding-bottom: 15px;
                    border-bottom: 1px solid #000;
                }
                .company-name {
                    font-size: 26px;
                    font-weight: bold;
                    margin-bottom: 8px;
                    letter-spacing: 1px;
                }
                .cotizacion-title { 
                    font-size: 20px;
                    color: #000; 
                    margin: 8px 0;
                    font-weight: bold;
                }
                .cotizacion-info { 
                    margin-bottom: 20px;
                    padding: 12px 0;
                    font-size: 13px;
                }
                .info-grid { 
                    display: grid; 
                    grid-template-columns: repeat(3, 1fr); 
                    gap: 12px;
                }
                .info-label { 
                    font-weight: bold; 
                    font-size: 12px;
                }
                .table { 
                    width: 100%; 
                    border-collapse: collapse; 
                    margin: 15px 0; 
                    font-size: 13px;
                    border-left: 1px solid #000;
                    border-right: 1px solid #000;
                }
                .table th { 
                    background: #f0f0f0 !important;
                    color: #000;
                    border-top: 1px solid #000;
                    border-bottom: 1px solid #000;
                    padding: 10px; 
                    text-align: center;
                    font-weight: bold;
                    font-size: 13px;
                }
                .table tbody tr td { 
                    border: none;
                    padding: 8px 4px;
                    text-align: center;
                }
                .table tbody tr td:nth-child(1) { 
                    text-align: left;
                    padding-left: 8px;
                }
                .table .total-row td {
                    border-top: 1px solid #000;
                    border-bottom: 1px solid #000;
                    padding: 10px 4px;
                }
                * {
                    box-shadow: none !important;
                    text-shadow: none !important;
                }
            </style>
        </head>
        <body>
            <div class="header">
                <div class="cotizacion-title">COTIZACIÓN No. ${cotizacionData.numero.replace('COT-', '').replace(/^0+/, '')}</div>
            </div>

            <div class="cotizacion-info">
                <div class="info-grid">
                    <div>
                        <span class="info-label">FECHA:</span>
                        <div>${fechaFormateada}</div>
                    </div>
                    <div>
                        <span class="info-label">CLIENTE:</span>
                        <div>${nombreClienteLimpio}</div>
                    </div>
                    <div>
                        <span class="info-label">TELÉFONO:</span>
                        <div>${cotizacionData.telefono || 'N/A'}</div>
                    </div>
                </div>
            </div>

            <table class="table">
                <thead>
                    <tr>
                        <th>PRODUCTO</th>
                        <th width="80">CANT</th>
                        <th width="110">PRECIO UNIT.</th>
                        <th width="120">VALOR TOTAL</th>
                    </tr>
                </thead>
                <tbody>
                    ${(cotizacionData.items || []).map(item => `
                        <tr>
                            <td style="text-align: left;">${item.nombre.toUpperCase()}</td>
                            <td>${item.cantidad}</td>
                            <td style="text-align: right;">${formatCurrency(item.precio_unitario)}</td>
                            <td style="text-align: right; font-weight: bold;">${formatCurrency(item.subtotal)}</td>
                        </tr>
                    `).join('')}
                    <tr class="total-row">
                        <td colspan="3" style="text-align: right; font-weight: bold; background: #f5f5f5 !important;">
                            TOTAL:
                        </td>
                        <td style="text-align: right; font-weight: bold; background: #e8e8e8 !important; font-size: 15px;">
                            ${formatCurrency(cotizacionData.total || 0)}
                        </td>
                    </tr>
                </tbody>
            </table>
        </body>
        </html>
    `;
}
}

module.exports = Database;