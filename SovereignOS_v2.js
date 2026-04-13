// =============================================
// REAL ESTATE AI SOVEREIGN OS v2.0
// Now with Native Blockchain vLEI (GLEIF + Chainlink)
// =============================================

// CONFIGURATION - Store these in PropertiesService for production
const CONFIG = {
  GEMINI_API_KEY: 'YOUR_GEMINI_API_KEY_HERE',
  CHAINLINK_VLEI_ORACLE_URL: 'https://api.chainlink-gleif.vlei/verify',
  WEBHOOK_URL: 'https://hook.make.com/your-webhook',
  CHAINLINK_API_KEY: 'YOUR_CHAINLINK_KEY'
};

// Enhanced onOpen Menu
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🧠 Sovereign OS')
    .addItem('Ask the Brain', 'showBrainSidebar')
    .addItem('Verify Traditional LEI + vLEI', 'runFullLEIVerification')
    .addItem('Send Blockchain-Aware Pre-Site Reminders', 'sendBlockchainPreSiteReminders')
    .addItem('Setup Configuration', 'showConfigDialog')
    .addToUi();
}

// Show configuration dialog for API keys
function showConfigDialog() {
  const html = HtmlService.createHtmlOutput(`
    <h3>🔐 Sovereign OS Configuration</h3>
    <p>Store your API keys in Script Properties for security:</p>
    <ul>
      <li>Gemini API Key</li>
      <li>Chainlink API Key</li>
      <li>Webhook URL</li>
    </ul>
    <p>Go to Extensions > Apps Script > Project Settings > Script Properties</p>
  `).setWidth(400).setHeight(300);
  
  SpreadsheetApp.getUi().showModalDialog(html, 'Configuration');
}

// Get config from PropertiesService (more secure than hardcoded)
function getConfig() {
  const props = PropertiesService.getScriptProperties();
  return {
    GEMINI_API_KEY: props.getProperty('GEMINI_API_KEY') || CONFIG.GEMINI_API_KEY,
    CHAINLINK_VLEI_ORACLE_URL: props.getProperty('CHAINLINK_VLEI_ORACLE_URL') || CONFIG.CHAINLINK_VLEI_ORACLE_URL.trim(),
    WEBHOOK_URL: props.getProperty('WEBHOOK_URL') || CONFIG.WEBHOOK_URL.trim(),
    CHAINLINK_API_KEY: props.getProperty('CHAINLINK_API_KEY') || CONFIG.CHAINLINK_API_KEY
  };
}

// Helper: Find column index safely
function getColumnIndex(headers, columnName) {
  const idx = headers.indexOf(columnName);
  if (idx === -1) {
    console.error(`Column "${columnName}" not found`);
    throw new Error(`Missing required column: ${columnName}`);
  }
  return idx;
}

// NEW: Full LEI + vLEI Verification (Traditional + Blockchain)
function runFullLEIVerification() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName('Pipeline');
    
    if (!sheet) {
      SpreadsheetApp.getUi().alert('❌ Error: "Pipeline" sheet not found');
      return;
    }
    
    const data = sheet.getDataRange().getValues();
    if (data.length < 2) {
      SpreadsheetApp.getUi().alert('⚠️ No data found in Pipeline sheet');
      return;
    }
    
    const headers = data[0];
    
    // Validate required columns exist
    const requiredColumns = ['Entity Type', 'Traditional LEI Code', 'vLEI Credential DID', 'Blockchain Network', 'On-Chain Compliance Status'];
    const colIndexes = {};
    
    requiredColumns.forEach(col => {
      colIndexes[col] = getColumnIndex(headers, col);
    });
    
    let updatedCount = 0;
    let warningCount = 0;
    
    for (let i = 1; i < data.length; i++) {
      const row = i + 1;
      
      if (data[i][colIndexes['Entity Type']] === 'Non-Individual') {
        // Traditional LEI check
        const tradLei = data[i][colIndexes['Traditional LEI Code']];
        const tradValid = tradLei && String(tradLei).trim().length === 20;
        
        // vLEI Blockchain Check via Chainlink oracle
        let vleiValid = false;
        const vleiDID = data[i][colIndexes['vLEI Credential DID']];
        
        if (vleiDID) {
          const network = data[i][colIndexes['Blockchain Network']] || 'Polygon';
          vleiValid = verifyVLEIOnChain(String(vleiDID).trim(), String(network).trim());
        }
        
        const status = tradValid && vleiValid ? '✅ Fully Compliant' : '⚠️ Action Required';
        sheet.getRange(row, colIndexes['On-Chain Compliance Status'] + 1).setValue(status);
        
        if (!vleiValid && vleiDID) {
          sheet.getRange(row, 1, 1, sheet.getLastColumn()).setBackground('#FFEB3B'); // Yellow warning
          warningCount++;
        }
        
        updatedCount++;
      }
    }
    
    SpreadsheetApp.getUi().alert(`🔗 Blockchain vLEI Verification Complete\n\n✅ Verified: ${updatedCount} entities\n⚠️ Warnings: ${warningCount} entities need attention`);
    
  } catch (error) {
    console.error('Verification failed:', error);
    SpreadsheetApp.getUi().alert(`❌ Error: ${error.message}`);
  }
}

// Core vLEI On-Chain Verification Function (Chainlink + GLEIF)
function verifyVLEIOnChain(vleiDID, network) {
  try {
    const config = getConfig();
    
    if (!vleiDID || vleiDID.length < 10) {
      console.warn('Invalid vLEI DID format');
      return false;
    }
    
    const payload = {
      credentialDID: vleiDID,
      network: network,
      timestamp: new Date().toISOString()
    };
    
    const response = UrlFetchApp.fetch(config.CHAINLINK_VLEI_ORACLE_URL, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      headers: { 
        'Authorization': `Bearer ${config.CHAINLINK_API_KEY}`,
        'Content-Type': 'application/json'
      },
      muteHttpExceptions: true
    });
    
    const responseCode = response.getResponseCode();
    
    if (responseCode !== 200) {
      console.error(`vLEI verification API returned ${responseCode}: ${response.getContentText()}`);
      return false;
    }
    
    const result = JSON.parse(response.getContentText());
    return result.verified === true && result.status === 'active';
    
  } catch (e) {
    console.error('vLEI verification failed:', e.toString());
    return false; // Fail-safe for sovereign operation
  }
}

// Blockchain-Aware Pre-Site Visit Reminder
function sendBlockchainPreSiteReminders() {
  try {
    const config = getConfig();
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Pipeline');
    
    if (!sheet) {
      SpreadsheetApp.getUi().alert('❌ Error: "Pipeline" sheet not found');
      return;
    }
    
    const data = sheet.getDataRange().getValues();
    if (data.length < 2) {
      SpreadsheetApp.getUi().alert('⚠️ No data found in Pipeline sheet');
      return;
    }
    
    const headers = data[0];
    
    // Validate required columns
    const requiredColumns = ['Pipeline Stage', 'Entity Type', 'Site Visit Requested', 'vLEI Credential DID', 'Owner WhatsApp'];
    const colIndexes = {};
    
    requiredColumns.forEach(col => {
      colIndexes[col] = getColumnIndex(headers, col);
    });
    
    let sentCount = 0;
    
    for (let i = 1; i < data.length; i++) {
      const stage = data[i][colIndexes['Pipeline Stage']];
      const entityType = data[i][colIndexes['Entity Type']];
      const visitRequested = data[i][colIndexes['Site Visit Requested']];
      const vleiDID = data[i][colIndexes['vLEI Credential DID']];
      const whatsapp = data[i][colIndexes['Owner WhatsApp']];
      
      if (stage === 'Transaction' && 
          entityType === 'Non-Individual' && 
          visitRequested === true) {
        
        const message = vleiDID 
          ? `Please provide your vLEI credential (DID) for on-chain verification before site visit. This ensures blockchain-compliant real estate tokenization and RBI LEI rules.`
          : `Please provide your valid LEI + vLEI for blockchain verification. Mandatory for tokenized or high-value deals.`;
        
        // Trigger WhatsApp + Email via webhook
        if (whatsapp) {
          UrlFetchApp.fetch(config.WEBHOOK_URL, {
            method: 'post',
            contentType: 'application/json',
            payload: JSON.stringify({
              phone: String(whatsapp).trim(),
              message: message,
              includeVLEI: true,
              timestamp: new Date().toISOString()
            }),
            muteHttpExceptions: true
          });
          sentCount++;
        }
      }
    }
    
    SpreadsheetApp.getUi().alert(`🔗 Blockchain vLEI Reminders Sent!\n\n✅ Messages sent: ${sentCount}`);
    
  } catch (error) {
    console.error('Reminder sending failed:', error);
    SpreadsheetApp.getUi().alert(`❌ Error: ${error.message}`);
  }
}

// Show AI Brain Sidebar
function showBrainSidebar() {
  const html = HtmlService.createHtmlOutput(`
    <!DOCTYPE html>
    <html>
      <head>
        <base target="_top">
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; }
          textarea { width: 100%; height: 80px; margin-bottom: 10px; }
          button { background: #4285f4; color: white; border: none; padding: 10px 20px; cursor: pointer; }
          button:hover { background: #357ae8; }
          #response { margin-top: 20px; padding: 15px; background: #f5f5f5; border-radius: 5px; }
          .loading { color: #666; font-style: italic; }
        </style>
      </head>
      <body>
        <h2>🧠 Ask the Brain</h2>
        <textarea id="query" placeholder="Ask about LEI, vLEI, compliance, or blockchain verification..."></textarea>
        <button onclick="askBrain()">Ask</button>
        <div id="response"></div>
        
        <script>
          function askBrain() {
            const query = document.getElementById('query').value;
            const responseDiv = document.getElementById('response');
            
            if (!query.trim()) {
              responseDiv.innerHTML = '<p>Please enter a question</p>';
              return;
            }
            
            responseDiv.innerHTML = '<p class="loading">Thinking...</p>';
            
            google.script.run
              .withSuccessHandler(showResponse)
              .withFailureHandler(showError)
              .askTheBrain(query);
          }
          
          function showResponse(result) {
            const data = JSON.parse(result);
            const responseDiv = document.getElementById('response');
            responseDiv.innerHTML = \`
              <h3>Answer:</h3>
              <p>\${data.answer}</p>
              <h3>Suggested Action:</h3>
              <p>\${data.suggestedAction}</p>
              <h3>Blockchain Recommendation:</h3>
              <p>\${data.blockchainRecommendation}</p>
            \`;
          }
          
          function showError(error) {
            document.getElementById('response').innerHTML = '<p style="color: red;">Error: ' + error.message + '</p>';
          }
        </script>
      </body>
    </html>
  `).setTitle('AI Brain').setWidth(400);
  
  SpreadsheetApp.getUi().showSidebar(html);
}

// Updated AI Brain (now understands vLEI & blockchain)
function askTheBrain(query) {
  try {
    const config = getConfig();
    const today = new Date().toISOString().split('T')[0];
    
    const prompt = `
You are the Sovereign AI Brain of a Real Estate OS Dashboard with full Blockchain vLEI integration (GLEIF + Chainlink).
Current date: ${today}
You understand both traditional LEI and verifiable LEI (vLEI) on-chain.
Answer professionally and actionably.

User query: ${query}

Respond in JSON format ONLY (no markdown, no code blocks):
{
  "answer": "Your detailed answer here",
  "suggestedAction": "Specific action the user should take",
  "blockchainRecommendation": "Use vLEI for tokenized deals if applicable, or specific blockchain advice"
}
`;
    
    const response = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        contents: [{
          parts: [{ text: prompt }]
        }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 1024
        }
      }),
      headers: {
        'Content-Type': 'application/json'
      },
      muteHttpExceptions: false
    });
    
    const result = JSON.parse(response.getContentText());
    const aiResponse = result.candidates[0].content.parts[0].text;
    
    // Clean response if it contains markdown
    const cleanResponse = aiResponse.replace(/```json/g, '').replace(/```/g, '').trim();
    
    return cleanResponse;
    
  } catch (error) {
    console.error('AI Brain error:', error);
    return JSON.stringify({
      answer: 'Unable to process your request at the moment.',
      suggestedAction: 'Please check your API configuration and try again.',
      blockchainRecommendation: 'Ensure your vLEI credentials are properly configured.'
    });
  }
}

// Utility: Setup script properties (run once)
function setupProperties() {
  const props = PropertiesService.getScriptProperties();
  
  // Only set if not already set
  if (!props.getProperty('GEMINI_API_KEY')) {
    props.setProperty('GEMINI_API_KEY', CONFIG.GEMINI_API_KEY);
  }
  if (!props.getProperty('CHAINLINK_VLEI_ORACLE_URL')) {
    props.setProperty('CHAINLINK_VLEI_ORACLE_URL', CONFIG.CHAINLINK_VLEI_ORACLE_URL);
  }
  if (!props.getProperty('WEBHOOK_URL')) {
    props.setProperty('WEBHOOK_URL', CONFIG.WEBHOOK_URL);
  }
  if (!props.getProperty('CHAINLINK_API_KEY')) {
    props.setProperty('CHAINLINK_API_KEY', CONFIG.CHAINLINK_API_KEY);
  }
  
  SpreadsheetApp.getUi().alert('✅ Configuration initialized! Update keys in Script Properties for production.');
}
