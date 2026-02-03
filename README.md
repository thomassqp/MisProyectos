# Sistema de Cotizaciones USB - DistriEmbellecer

Sistema de cotizaciones portable desarrollado con Electron y SQLite, diseñado para funcionar exclusivamente desde USB.

##  Características

- ✅ Gestión de productos (4000+ productos)
- ✅ Gestión de clientes
- ✅ Generación de cotizaciones en PDF
- ✅ Sistema portable (solo funciona desde USB)
- ✅ Backup automático diario
- ✅ Compatible con Windows 7, 8, 10 y 11 (32 y 64 bits)

##  Tecnologías

- Electron 22.3.27
- Better-SQLite3
- Node.js
- JavaScript

##  Instalación
```bash
npm install
npx electron-rebuild -f -w better-sqlite3
npm start
```

##  Build
```bash
npx electron-rebuild -f -w better-sqlite3 --version=22.3.27 --arch=ia32
npx electron-packager . "SistemaCotizaciones" --platform=win32 --arch=ia32 --out=dist --overwrite --electron-version=22.3.27
```

##  Contacto

Desarrollado para DistriEmbellecer Colombia
+57 3195965218