import './style.css';
import { CORE_VERSION } from 'sprite-forge-core';

const app = document.getElementById('app');
if (app) {
  app.innerHTML = `<main class="app"><h1>SpriteForge</h1><p>Core v${CORE_VERSION}</p></main>`;
}
