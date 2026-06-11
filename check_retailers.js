const axios = require('axios');
const { exec } = require('child_process');
require('dotenv').config();

const {
    BASE_URL,
    DISTRICT_ID,
    PRODUCT_TYPE_ID,
    IS_DELIVERY,
    NO_OF_BEG,
    VERIFICATION_TOKEN,
    COOKIE,
    POLL_INTERVAL_MS,
    TWILIO_ACCOUNT_SID,
    TWILIO_AUTH_TOKEN,
    TWILIO_FROM_NUMBER,
    TWILIO_TO_NUMBERS
} = process.env;

const twilio = require('twilio');
const client = TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN ? twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN) : null;

// Define your blocks here: { "Name": "ID" }
const BLOCKS = {
    "Basoda": "4042",
    // "vidisha": "4048",
    // "kurwai": "4048"
};

function playSound() {
    console.log('🔔 Playing alert sound...');
    exec(`powershell -c "(New-Object Media.SoundPlayer 'C:\\Windows\\Media\\Alarm01.wav').PlaySync()"`);
}

async function sendWhatsAppAlert(blockName, retailers) {
    if (!client) {
        console.warn('⚠️ Twilio not configured. Skipping WhatsApp alert.');
        return;
    }

    if (!TWILIO_TO_NUMBERS) {
        console.warn('⚠️ No recipients configured in TWILIO_TO_NUMBERS.');
        return;
    }

    const recipients = TWILIO_TO_NUMBERS.split(',').map(n => n.trim());
    const retailerList = retailers.map(r => `• ${r.Retailer_Name || r.Agency_Name} (Stock: ${r.Stock_Available || 'N/A'})`).join('\n');
    const message = `✅ *Retailers Found in ${blockName}!*\n\n${retailerList}\n\nCheck now!`;

    for (const to of recipients) {
        try {
            await client.messages.create({
                forceDelivery: true,
                body: message,
                from: TWILIO_FROM_NUMBER,
                to: to
            });
            console.log(`📱 WhatsApp alert sent to ${to} for ${blockName}!`);
        } catch (error) {
            console.error(`❌ Error sending WhatsApp message to ${to}:`, error.message);
        }
    }
}

async function checkRetailers(blockName, blockId) {
    console.log(`[${new Date().toLocaleString()}] [${blockName}] Checking retailer availability...`);

    const url = `${BASE_URL}?Block_Id=${blockId}&District_id=${DISTRICT_ID}&Ferti_Product_Type_ID=${PRODUCT_TYPE_ID}&Is_Delivery=${IS_DELIVERY}&NoofBeg=${NO_OF_BEG}`;

    try {
        const response = await axios.post(url, {}, {
            headers: {
                '__requestverificationtoken': VERIFICATION_TOKEN,
                'Cookie': COOKIE,
                'Content-Type': 'application/json; charset=utf-8',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36',
                'Accept': 'application/json, text/plain, */*',
                'Origin': 'https://evikas.mpkrishi.mp.gov.in',
                'Referer': 'https://evikas.mpkrishi.mp.gov.in/FarmerProfile/FarmerProfileManagement'
            }
        });

        const data = response.data;

        if (data && Array.isArray(data)) {
            // Filter out placeholder retailers (Retailer_Id: 0)
            const validRetailers = data.filter(r => r.Retailer_Id != 0 && r.Retailer_Id != '0');

            if (validRetailers.length > 0) {
                console.log(`✅ [${blockName}] Retailers found!`);
                console.table(validRetailers.map(r => ({
                    Name: r.Retailer_Name || r.Agency_Name,
                    Mobile: r.Mobile_No || r.Ret_Mobile,
                    Stock: r.Stock_Available || 'N/A'
                })));
                playSound();
                sendWhatsAppAlert(blockName, validRetailers);
            } else {
                console.log(`❌ [${blockName}] No valid retailers.`);
            }
        }

    } catch (error) {
        console.error(`❌ [${blockName}] Error:`, error.message);
    }
}

async function checkAllBlocks() {
    for (const [name, id] of Object.entries(BLOCKS)) {
        await checkRetailers(name, id);
    }
}

// Initial check
checkAllBlocks();

// Polling interval
const interval = parseInt(POLL_INTERVAL_MS) || 30000;
setInterval(checkAllBlocks, interval);

console.log(`Retailer checker started for ${Object.keys(BLOCKS).length} blocks. Polling every ${interval / 1000} seconds.`);
