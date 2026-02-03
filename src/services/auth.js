const crypto = require('crypto');

class AuthService {
  constructor(db) {
    this.db = db;
  }

  hashPassword(password) {
    return crypto.createHash('sha256').update(password).digest('hex');
  }

  authenticate(username, password) {
    return new Promise((resolve, reject) => {
      try {
        const db = this.db.connect();
        const hashedPassword = this.hashPassword(password);
        
        db.get(
          'SELECT id, usuario, nombre_completo, nivel_acceso FROM usuarios WHERE usuario = ? AND password = ? AND activo = 1',
          [username, hashedPassword],
          (err, user) => {
            if (err) {
              reject({ success: false, message: 'Error en la consulta de base de datos' });
              return;
            }
            
            if (user) {
              resolve({ 
                success: true, 
                user: { 
                  id: user.id, 
                  username: user.usuario, 
                  name: user.nombre_completo, 
                  accessLevel: user.nivel_acceso 
                } 
              });
            } else {
              resolve({ success: false, message: 'Usuario o contraseña incorrectos' });
            }
          }
        );
      } catch (error) {
        reject({ success: false, message: 'Error del sistema durante la autenticación' });
      }
    });
  }
}

module.exports = AuthService;
