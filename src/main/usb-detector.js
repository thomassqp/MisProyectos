const { app, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

class USBDetector {
    constructor() {
        this.usbDriveLetter = null;
        this.appPath = null;
        this.isRunningFromUSB = false;
    }

    detectUSB() {
        const exePath = process.execPath;
        const appPath = path.dirname(exePath);
        
        console.log('📁 Ruta de ejecución:', exePath);
        
        // Verificar si la ruta contiene letra de unidad removible
        const driveLetter = appPath.substring(0, 2);
        const removableDrives = this.getRemovableDrives();
        
        if (removableDrives.includes(driveLetter)) {
            this.usbDriveLetter = driveLetter;
            this.appPath = appPath;
            this.isRunningFromUSB = true;
            console.log('✅ Aplicación ejecutándose desde USB:', driveLetter);
            return true;
        }
        
        console.log('❌ No se detectó USB, ejecutando localmente');
        this.isRunningFromUSB = false;
        return false;
    }

    getRemovableDrives() {
        const drives = [];
        
        if (process.platform === 'win32') {
            try {
                const { execSync } = require('child_process');
                const result = execSync('wmic logicaldisk where drivetype=2 get deviceid').toString();
                const lines = result.split('\n');
                
                lines.forEach(line => {
                    const match = line.match(/([A-Z]):/);
                    if (match) {
                        drives.push(match[1] + ':');
                    }
                });
            } catch (error) {
                console.error('Error detectando unidades:', error);
            }
        }
        
        return drives;
    }

    getUSBDataPath() {
        if (!this.isRunningFromUSB || !this.usbDriveLetter) {
            return null;
        }
        
        const usbDataPath = path.join(this.appPath, 'app_data');
        
        if (!fs.existsSync(usbDataPath)) {
            fs.mkdirSync(usbDataPath, { recursive: true });
        }
        
        return usbDataPath;
    }

    validateUSB() {
        if (!this.isRunningFromUSB) {
            return { valid: false, message: 'La aplicación debe ejecutarse desde USB' };
        }
        
        const drives = this.getRemovableDrives();
        if (!drives.includes(this.usbDriveLetter)) {
            return { 
                valid: false, 
                message: 'USB desconectado. Conecte la USB para continuar.' 
            };
        }
        
        return { valid: true, message: 'USB conectado correctamente' };
    }
}

module.exports = USBDetector;