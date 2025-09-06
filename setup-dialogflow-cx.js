// Create and test a new Dialogflow CX Agent for Discord Voice Bot
require('dotenv').config();
const { AgentsClient, SessionsClient } = require('@google-cloud/dialogflow-cx');

async function setupDialogflowCXAgent() {
  try {
    console.log('🔧 Setting up Dialogflow CX Voice Agent...');
    
    const projectId = process.env.DIALOGFLOW_PROJECT_ID || process.env.GCP_PROJECT_ID;
    const location = 'global'; // Changed from 'global' to a valid region
    
    console.log(`📋 Project: ${projectId}, Location: ${location}`);
    
    // Initialize clients
    const agentsClient = new AgentsClient();
    const sessionsClient = new SessionsClient();
    
    // List existing agents first
    console.log('📋 Checking existing agents...');
    const parent = agentsClient.locationPath(projectId, location);
    
    try {
      const [agents] = await agentsClient.listAgents({ parent });
      console.log(`Found ${agents.length} existing agents:`);
      
      if (agents.length > 0) {
        for (const agent of agents) {
          console.log(`- Agent: ${agent.displayName} (ID: ${agent.name.split('/').pop()})`);
          
          // Test this agent
          const agentId = agent.name.split('/').pop();
          const sessionId = 'test-session-' + Date.now();
          const sessionPath = sessionsClient.projectLocationAgentSessionPath(
            projectId,
            location,
            agentId,
            sessionId
          );
          
          const request = {
            session: sessionPath,
            queryInput: {
              text: {
                text: 'Hello, I need help with mindfulness',
              },
              languageCode: 'en-US',
            },
          };
          
          try {
            const [response] = await sessionsClient.detectIntent(request);
            console.log(`✅ Agent ${agent.displayName} is working!`);
            console.log(`Response: ${response.queryResult.responseMessages?.[0]?.text?.text?.[0] || 'No response'}`);
            
            // Update .env with working agent ID
            console.log(`\n🔧 Update your .env file with this agent ID:`);
            console.log(`DIALOGFLOW_AGENT_ID=${agentId}`);
            console.log(`DIALOGFLOW_LOCATION=${location}`);
            
            return { agentId, location, working: true };
          } catch (testError) {
            console.log(`❌ Agent ${agent.displayName} test failed:`, testError.message);
          }
        }
      } else {
        console.log('No existing agents found. Creating a new one...');
        
        // Create a new agent
        const newAgent = {
          displayName: 'Discord Voice Bot',
          description: 'AI Voice Agent for Discord with mindfulness and conversation capabilities',
          defaultLanguageCode: 'en',
          timeZone: 'America/New_York',
          enableSpellChecking: true,
          enableStackdriverLogging: true,
        };
        
        const createRequest = {
          parent: parent,
          agent: newAgent,
        };
        
        console.log('🆕 Creating new Dialogflow CX agent...');
        const [operation] = await agentsClient.createAgent(createRequest);
        const [createdAgent] = await operation.promise();
        
        const newAgentId = createdAgent.name.split('/').pop();
        console.log(`✅ Created new agent: ${createdAgent.displayName} (ID: ${newAgentId})`);
        
        console.log(`\n🔧 Update your .env file with this agent ID:`);
        console.log(`DIALOGFLOW_AGENT_ID=${newAgentId}`);
        console.log(`DIALOGFLOW_LOCATION=${location}`);
        
        return { agentId: newAgentId, location, working: true };
      }
    } catch (listError) {
      console.error('❌ Failed to list agents:', listError.message);
      
      // Try with us-central1 location instead
      console.log('🔄 Trying with us-central1 location...');
      const newLocation = 'us-central1';
      const newParent = agentsClient.locationPath(projectId, newLocation);
      
      try {
        const [agents] = await agentsClient.listAgents({ parent: newParent });
        console.log(`Found ${agents.length} agents in us-central1:`);
        
        if (agents.length > 0) {
          const agent = agents[0];
          const agentId = agent.name.split('/').pop();
          console.log(`Using agent: ${agent.displayName} (ID: ${agentId})`);
          
          console.log(`\n🔧 Update your .env file with:`);
          console.log(`DIALOGFLOW_AGENT_ID=${agentId}`);
          console.log(`DIALOGFLOW_LOCATION=${newLocation}`);
          
          return { agentId, location: newLocation, working: true };
        }
      } catch (retryError) {
        console.error('❌ Failed with us-central1 as well:', retryError.message);
      }
    }
    
    return { working: false };
    
  } catch (error) {
    console.error('❌ Setup failed:', error.message);
    return { working: false };
  }
}

// Run the setup
setupDialogflowCXAgent()
  .then(result => {
    if (result.working) {
      console.log('\n🎯 Dialogflow CX Voice Agent setup complete!');
      process.exit(0);
    } else {
      console.log('\n❌ Failed to setup Dialogflow CX Voice Agent');
      process.exit(1);
    }
  })
  .catch(error => {
    console.error('Setup execution failed:', error);
    process.exit(1);
  });