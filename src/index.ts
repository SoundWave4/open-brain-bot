require('dotenv').config();

const { startWhatsApp } = require('./whatsapp');

console.log('Starting Open Brain bot...');
startWhatsApp();
