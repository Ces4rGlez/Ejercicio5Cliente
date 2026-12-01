import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { htmlReport } from 'https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.2/index.js';

// ==============================================================================
// Escenario de Prueba de Carga Controlada (Ramp-up -> Hold -> Ramp-down)
// Diseñado para límites de infraestructura Cloud (Render Free Tier 512MB RAM)
// ==============================================================================
export const options = {
  stages: [
    { duration: '20s', target: 5 },  // Subida gradual a 5 usuarios virtuales
    { duration: '40s', target: 10 }, // Carga sostenida con 10 usuarios concurrentes
    { duration: '15s', target: 0 },  // Descenso ordenado a 0
  ],
  thresholds: {
    // Tasa de fallos menor al 2%
    http_req_failed: ['rate<0.02'],
    // 95% de las peticiones deben responder en menos de 1800 ms (cumpliendo límites cloud)
    http_req_duration: ['p(95)<1800', 'p(90)<1200', 'avg<800'],
  },
};

const BASE_FRONTEND = __ENV.FRONTEND_URL || 'https://ejercicio5-frontend.onrender.com';
const BASE_BACKEND = __ENV.BACKEND_URL || 'https://ejercicio5-backend.onrender.com';

const jsonHeaders = {
  headers: {
    'Content-Type': 'application/json',
    'User-Agent': 'k6-load-test-agent',
  },
};

export default function () {
  group('Flujo 1: Acceso a Vistas Públicas (Frontend)', function () {
    const resHome = http.get(`${BASE_FRONTEND}/login`);
    check(resHome, {
      'Frontend /login status 200': (r) => r.status === 200,
    });
  });

  group('Flujo 2: Consulta de Datos de Negocio (Backend + Aiven MySQL)', function () {
    // Consulta de lista de proyectos
    const resProyectos = http.post(`${BASE_BACKEND}/buscarProyectos`, null, jsonHeaders);
    check(resProyectos, {
      'Backend /buscarProyectos status 200': (r) => r.status === 200,
      'Proyectos contiene datos': (r) => r.body.length > 5,
    });

    // Consulta de usuarios registrados
    const resUsuarios = http.post(`${BASE_BACKEND}/buscarUsuarios`, null, jsonHeaders);
    check(resUsuarios, {
      'Backend /buscarUsuarios status 200': (r) => r.status === 200,
      'Usuarios contiene datos': (r) => r.body.includes('correo_electronico'),
    });
  });

  group('Flujo 3: Verificación de Login Integrado (Frontend a Backend)', function () {
    const loginPayload = JSON.stringify({
      correo_electronico: 'ana22533@cbtis75.edu.mx',
      contrasena: '0722',
    });

    const resLogin = http.post(`${BASE_FRONTEND}/verificarLogin`, loginPayload, jsonHeaders);
    check(resLogin, {
      'Frontend /verificarLogin status 200': (r) => r.status === 200,
      'Usuario autenticado correctamente': (r) => r.body.includes('Ana Paola'),
    });
  });

  // Pausa entre 1 y 2 segundos simulando tiempo de reflexión de usuario real
  sleep(Math.random() * 1 + 1);
}

// Generación de resumen de resultados (HTML + JSON + Consola) para informe técnico
export function handleSummary(data) {
  return {
    'reports/load-test-report.html': htmlReport(data),
    'reports/load-test-summary.json': JSON.stringify(data, null, 2),
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
  };
}
