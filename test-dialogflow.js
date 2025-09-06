require('dotenv').config();
const { SessionsClient } = require('@google-cloud/dialogflow-cx');

// Initialize Dialogflow CX client
const dfClient = new SessionsClient();

async function testDialogflowConnection() {
  console.log('🔍 Testing Dialogflow CX connection...');

  try {
    const projectId = process.env.DIALOGFLOW_PROJECT_ID || 'chapterbots';
    const location = process.env.DIALOGFLOW_LOCATION || 'global';
    const agentId = process.env.DIALOGFLOW_AGENT_ID || '7c095b66-724d-4a3e-82a2-23006b3ede4e';

    console.log(`Project: ${projectId}`);
    console.log(`Location: ${location}`);
    console.log(`Agent ID: ${agentId}`);

    // Test the session path creation
    const sessionPath = dfClient.projectLocationAgentSessionPath(
      projectId,
      location,
      agentId,
      'test-session'
    );

    console.log(`✅ Session path created: ${sessionPath}`);

    // Test a simple detectIntent call
    const request = {
      session: sessionPath,
      queryInput: {
        text: {
          text: 'Hello',
        },
        languageCode: 'en-US',
      },
    };

    console.log('🔍 Making detectIntent request...');
    const [response] = await dfClient.detectIntent(request);
    console.log('✅ Dialogflow response received!');
    console.log('Response:', JSON.stringify(response.queryResult, null, 2));

  } catch (error) {
    console.error('❌ Dialogflow test failed:');
    console.error('Error code:', error.code);
    console.error('Error message:', error.message);
    console.error('Full error:', JSON.stringify(error, null, 2));
  }
}

testDialogflowConnection();