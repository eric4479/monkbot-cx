// Test Dialogflow CX Voice Agent Configuration
require('dotenv').config();
const { SessionsClient } = require('@google-cloud/dialogflow-cx');

async function testDialogflowCX() {
  try {
    console.log('🔍 Testing Dialogflow CX Configuration...');
    
    // Initialize the client
    const client = new SessionsClient();
    
    // Configuration from environment
    const projectId = process.env.DIALOGFLOW_PROJECT_ID || process.env.GCP_PROJECT_ID;
    const location = process.env.DIALOGFLOW_LOCATION || 'global';
    const agentId = process.env.DIALOGFLOW_AGENT_ID;
    
    console.log(`📋 Configuration:
    - Project ID: ${projectId}
    - Location: ${location}
    - Agent ID: ${agentId}
    - Credentials: ${process.env.GOOGLE_APPLICATION_CREDENTIALS}
    `);
    
    if (!projectId || !agentId) {
      throw new Error('Missing required Dialogflow CX configuration');
    }
    
    // Create session path
    const sessionId = 'test-session-' + Date.now();
    const sessionPath = client.projectLocationAgentSessionPath(
      projectId,
      location,
      agentId,
      sessionId
    );
    
    console.log(`🔗 Session Path: ${sessionPath}`);
    
    // Test request
    const request = {
      session: sessionPath,
      queryInput: {
        text: {
          text: 'Hello, can you help me with mindfulness?',
        },
        languageCode: 'en-US',
      },
    };
    
    console.log('🚀 Sending test query to Dialogflow CX...');
    const [response] = await client.detectIntent(request);
    
    console.log('✅ Dialogflow CX Response:');
    console.log(`Intent: ${response.queryResult.intent?.displayName || 'No intent detected'}`);
    console.log(`Response: ${response.queryResult.responseMessages?.[0]?.text?.text?.[0] || 'No response'}`);
    console.log(`Confidence: ${response.queryResult.intentDetectionConfidence || 'N/A'}`);
    
    // Test voice-related query
    const voiceRequest = {
      session: sessionPath,
      queryInput: {
        text: {
          text: 'I want to practice meditation',
        },
        languageCode: 'en-US',
      },
    };
    
    console.log('\n🎙️ Testing voice-related query...');
    const [voiceResponse] = await client.detectIntent(voiceRequest);
    
    console.log('✅ Voice Query Response:');
    console.log(`Intent: ${voiceResponse.queryResult.intent?.displayName || 'No intent detected'}`);
    console.log(`Response: ${voiceResponse.queryResult.responseMessages?.[0]?.text?.text?.[0] || 'No response'}`);
    
    console.log('\n🎯 Dialogflow CX Voice Agent is working correctly!');
    return true;
    
  } catch (error) {
    console.error('❌ Dialogflow CX Test Failed:', error.message);
    console.error('Full error:', error);
    return false;
  }
}

// Run the test
testDialogflowCX()
  .then(success => {
    process.exit(success ? 0 : 1);
  })
  .catch(error => {
    console.error('Test execution failed:', error);
    process.exit(1);
  });