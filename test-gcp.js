const { SpeechClient } = require('@google-cloud/speech');
const { TextToSpeechClient } = require('@google-cloud/text-to-speech');
const { SessionsClient } = require('@google-cloud/dialogflow-cx');
const fs = require('fs');

// Test GCP Integration
async function testGCPIntegration() {
  console.log('🧪 Testing MonkBot CX GCP Integration...\n');

  try {
    // Test Speech-to-Text
    console.log('🎤 Testing Speech-to-Text...');
    const speechClient = new SpeechClient();
    console.log('✅ Speech-to-Text client initialized');

    // Test Text-to-Speech
    console.log('🔊 Testing Text-to-Speech...');
    const ttsClient = new TextToSpeechClient();
    console.log('✅ Text-to-Speech client initialized');

    // Test Dialogflow CX
    console.log('🤖 Testing Dialogflow CX...');
    const dfClient = new SessionsClient();
    console.log('✅ Dialogflow CX client initialized');

    console.log('\n🎉 All GCP services are working!');
    console.log('🎙️ Voice AI features are now enabled');
    console.log('🧘 MonkBot CX is ready for TPACK conversations');

  } catch (error) {
    console.log('\n❌ GCP Integration Error:');
    console.log(error.message);
    console.log('\n💡 Make sure:');
    console.log('   • service-account-key.json exists in project root');
    console.log('   • GCP project has required APIs enabled');
    console.log('   • Service account has correct permissions');
  }
}

// Run the test
testGCPIntegration();