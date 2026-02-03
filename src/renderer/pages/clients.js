// src/renderer/pages/clients.js
const { ipcRenderer } = require('electron');

class ClientsManager {
    constructor() {
        this.clientes = [];
        this.clienteEditando = null;
        this.init();
    }

    init() {
        console.log('✅ Módulo de clientes inicializado');
        this.cargarClientes();
        this.setupEventListeners();
    }

    setupEventListeners() {
        // Botón nuevo cliente
        const btnNuevoCliente = document.getElementById('btnNuevoCliente');
        if (btnNuevoCliente) {
            btnNuevoCliente.addEventListener('click', () => {
                this.mostrarModalCliente();
            });
        }

        // Buscar clientes
        const buscarClientes = document.getElementById('buscarClientes');
        if (buscarClientes) {
            buscarClientes.addEventListener('input', (e) => {
                this.buscarClientes(e.target.value);
            });
        }

        // Guardar cliente
        const btnGuardarCliente = document.getElementById('btnGuardarCliente');
        if (btnGuardarCliente) {
            btnGuardarCliente.addEventListener('click', () => {
                this.guardarCliente();
            });
        }

        // Cerrar modal
        const btnCerrarModal = document.getElementById('btnCerrarModalCliente');
        if (btnCerrarModal) {
            btnCerrarModal.addEventListener('click', () => {
                this.cerrarModalCliente();
            });
        }
    }

    async cargarClientes() {
        try {
            console.log('📥 Cargando clientes...');
            const response = await ipcRenderer.invoke('obtener-clientes');
            if (response.success) {
                this.clientes = response.data;
                console.log(`✅ ${this.clientes.length} clientes cargados`);
                this.mostrarClientes();
            } else {
                console.error('Error en respuesta:', response);
            }
        } catch (error) {
            console.error('❌ Error cargando clientes:', error);
            this.mostrarError('Error al cargar los clientes');
        }
    }

    async buscarClientes(termino) {
        if (!termino.trim()) {
            this.cargarClientes();
            return;
        }

        try {
            const response = await ipcRenderer.invoke('buscar-clientes', termino);
            if (response.success) {
                this.clientes = response.data;
                this.mostrarClientes();
            }
        } catch (error) {
            console.error('Error buscando clientes:', error);
        }
    }

    mostrarClientes() {
        const tbody = document.getElementById('tablaClientesBody');
        if (!tbody) {
            console.error('❌ No se encontró tablaClientesBody');
            return;
        }

        tbody.innerHTML = '';

        if (this.clientes.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="5" class="px-6 py-4 text-center text-sm text-gray-500">
                        No hay clientes registrados
                    </td>
                </tr>
            `;
            return;
        }

        this.clientes.forEach(cliente => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    ${cliente.codigo_cliente}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    ${cliente.nombre_completo}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    ${cliente.telefono || 'N/A'}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    ${new Date(cliente.fecha_creacion).toLocaleDateString()}
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <button class="btn-editar-cliente text-indigo-600 hover:text-indigo-900 mr-3" 
                            data-id="${cliente.id}">
                        Editar
                    </button>
                    <button class="btn-eliminar-cliente text-red-600 hover:text-red-900" 
                            data-id="${cliente.id}">
                        Eliminar
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        this.agregarEventListenersBotones();
    }

    agregarEventListenersBotones() {
        // Botones editar
        document.querySelectorAll('.btn-editar-cliente').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.target.getAttribute('data-id');
                this.editarCliente(id);
            });
        });

        // Botones eliminar
        document.querySelectorAll('.btn-eliminar-cliente').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.target.getAttribute('data-id');
                this.eliminarCliente(id);
            });
        });
    }

    mostrarModalCliente(cliente = null) {
        this.clienteEditando = cliente;
        const modal = document.getElementById('modalCliente');
        const titulo = document.getElementById('modalClienteTitulo');
        
        if (!modal) {
            console.error('❌ No se encontró modalCliente');
            return;
        }
        
        if (cliente) {
            titulo.textContent = 'Editar Cliente';
            document.getElementById('clienteNombre').value = cliente.nombre_completo;
            document.getElementById('clienteTelefono').value = cliente.telefono || '';
        } else {
            titulo.textContent = 'Nuevo Cliente';
            document.getElementById('clienteNombre').value = '';
            document.getElementById('clienteTelefono').value = '';
        }
        
        modal.classList.remove('hidden');
    }

    cerrarModalCliente() {
        const modal = document.getElementById('modalCliente');
        if (modal) {
            modal.classList.add('hidden');
        }
        this.clienteEditando = null;
    }

    async guardarCliente() {
        const nombre = document.getElementById('clienteNombre').value.trim();
        const telefono = document.getElementById('clienteTelefono').value.trim();

        if (!nombre) {
            this.mostrarError('El nombre es obligatorio');
            return;
        }

        const clienteData = {
            nombre_completo: nombre,
            telefono: telefono
        };

        try {
            let response;
            if (this.clienteEditando) {
                response = await ipcRenderer.invoke('actualizar-cliente', this.clienteEditando.id, clienteData);
            } else {
                response = await ipcRenderer.invoke('crear-cliente', clienteData);
            }

            if (response.success) {
                this.mostrarExito(response.message);
                this.cerrarModalCliente();
                this.cargarClientes();
            } else {
                this.mostrarError(response.message || 'Error al guardar cliente');
            }
        } catch (error) {
            console.error('Error guardando cliente:', error);
            this.mostrarError('Error al guardar el cliente');
        }
    }

    async editarCliente(id) {
        try {
            const cliente = await ipcRenderer.invoke('obtener-cliente-por-id', id);
            if (cliente) {
                this.mostrarModalCliente(cliente);
            }
        } catch (error) {
            console.error('Error cargando cliente:', error);
            this.mostrarError('Error al cargar el cliente');
        }
    }

    async eliminarCliente(id) {
        if (!confirm('¿Estás seguro de que quieres eliminar este cliente?')) {
            return;
        }

        try {
            const response = await ipcRenderer.invoke('eliminar-cliente', id);
            if (response.success) {
                this.mostrarExito(response.message);
                this.cargarClientes();
            } else {
                this.mostrarError(response.message || 'Error al eliminar cliente');
            }
        } catch (error) {
            console.error('Error eliminando cliente:', error);
            this.mostrarError('Error al eliminar el cliente');
        }
    }

    mostrarError(mensaje) {
        
        alert(`Error: ${mensaje}`);
    }

    mostrarExito(mensaje) {
        
        alert(`Éxito: ${mensaje}`);
    }
}

// Inicializar cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', () => {
    window.clientesManager = new ClientsManager();
});

module.exports = ClientsManager;