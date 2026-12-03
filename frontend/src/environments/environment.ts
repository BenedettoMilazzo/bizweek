// Configurazione di sviluppo. In produzione viene sostituito da environment.prod.ts (angular.json fileReplacements).
// Nel browser le API usano URL relativi /api/v1 inoltrati al backend :8000 da proxy.conf.json.
export const environment = {
  production: false,
  apiUrl: '/api/v1',
  // URL usato dal server SSR per chiamare le API (puo' essere interno)
  serverApiUrl: 'http://127.0.0.1:8000/api/v1',
  siteUrl: 'http://127.0.0.1:4200',
  sitesBaseDomain: 'insegna.site',
  // Host Laravel (preview builder, postMessage); /api e /storage passano dal proxy
  backendUrl: 'http://127.0.0.1:8000',
};
