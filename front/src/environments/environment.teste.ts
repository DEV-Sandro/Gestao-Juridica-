// Ambiente de TESTE publicado (Firebase Hosting + Cloud Run do projeto justapro-teste).
// Igual ao ambiente local, mas com chamadas relativas a /api (o Hosting encaminha para o Cloud Run).
export const environment = {
  production: true,
  apiUrl: '',
  firebase: {
    apiKey: 'AIzaSyCqhgqxa0--7hzvcEdx-wzyt5sgmtIkp38',
    authDomain: 'justapro-teste.firebaseapp.com',
    projectId: 'justapro-teste',
    storageBucket: 'justapro-teste.firebasestorage.app',
    messagingSenderId: '1034871091703',
    appId: '1:1034871091703:web:b707ef205c23726fd73ef2'
  }
};
