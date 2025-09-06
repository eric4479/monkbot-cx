require('dotenv').config();

// Enhanced environment variable validation
console.log('🔍 Checking environment variables...');

if (!process.env.DISCORD_TOKEN) {
  console.error('❌ DISCORD_TOKEN environment variable is not set');
  console.error('Please ensure DISCORD_TOKEN is configured in your deployment environment');
  process.exit(1);
}

// Check for Google Cloud authentication
const googleAuthPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || './service-account-key.json';
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.log('⚠️ GOOGLE_APPLICATION_CREDENTIALS not set, trying default path: ./service-account-key.json');
  process.env.GOOGLE_APPLICATION_CREDENTIALS = './service-account-key.json';
}

// Validate service account key exists
try {
  if (fs.existsSync(googleAuthPath)) {
    console.log('✅ Service account key file found');
    const keyContent = fs.readFileSync(googleAuthPath, 'utf8');
    const keyData = JSON.parse(keyContent);
    if (keyData.project_id) {
      console.log(`✅ Service account for project: ${keyData.project_id}`);
    }
  } else {
    console.error('❌ Service account key file not found at:', googleAuthPath);
    console.error('Please ensure service-account-key.json exists or set GOOGLE_APPLICATION_CREDENTIALS');
  }
} catch (error) {
  console.error('❌ Error reading service account key:', error.message);
}

// Check project configuration
const projectId = process.env.GCP_PROJECT_ID || process.env.DIALOGFLOW_PROJECT_ID;
if (!projectId) {
  console.warn('⚠️ No Google Cloud project ID set (GCP_PROJECT_ID or DIALOGFLOW_PROJECT_ID)');
  console.warn('TTS and Dialogflow services may not work properly');
} else {
  console.log(`✅ Google Cloud project ID: ${projectId}`);
}

if (!process.env.DIALOGFLOW_AGENT_ID) {
  console.warn('⚠️ DIALOGFLOW_AGENT_ID environment variable is not set');
  console.warn('Dialogflow CX integration will use fallback responses');
} else {
  console.log(`✅ Dialogflow agent ID configured`);
}

console.log('✅ Environment validation complete\n');
const { Client, GatewayIntentBits } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus, VoiceReceiver, VoiceConnectionStatus, entersState } = require('@discordjs/voice');
const { SpeechClient } = require('@google-cloud/speech');
const { TextToSpeechClient } = require('@google-cloud/text-to-speech');
const { SessionsClient } = require('@google-cloud/dialogflow-cx');
const express = require('express');
const fs = require('fs');
const path = require('path');

// Audio dependencies for Discord voice
try {
  require('libsodium-wrappers');
  console.log('✅ libsodium-wrappers loaded for voice encryption');
} catch (error) {
  console.warn('⚠️ No sodium library found - voice encryption may not work properly');
}

// Opus encoder for voice
try {
  require('@discordjs/opus');
  console.log('✅ @discordjs/opus loaded for audio encoding');
} catch (error) {
  try {
    require('opusscript');
    console.log('✅ opusscript loaded for audio encoding');
  } catch (fallbackError) {
    console.warn('⚠️ No opus library found - voice audio may not work properly');
  }
}

const app = express();
const PORT = process.env.PORT || 3000;

// Set up Google Cloud authentication using service account key
process.env.GOOGLE_APPLICATION_CREDENTIALS = './service-account-key.json';

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CORS middleware for development - RESTRICT IN PRODUCTION
app.use((req, res, next) => {
  // In production, specify allowed origins instead of '*'
  const allowedOrigins = process.env.NODE_ENV === 'production'
    ? ['https://yourdomain.com'] // Replace with your actual domain
    : ['http://localhost:3000', 'http://127.0.0.1:3000'];

  const origin = req.headers.origin;
  if (allowedOrigins.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
  }

  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
  } else {
    next();
  }
});

// Simple API key authentication middleware
const authenticateRequest = (req, res, next) => {
  const apiKey = req.headers['x-api-key'] || req.query.apiKey;

  if (process.env.NODE_ENV === 'production') {
    const validApiKey = process.env.API_KEY;
    if (!apiKey || apiKey !== validApiKey) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Valid API key required'
      });
    }
  }

  next();
};

// Routes
app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to Link',
    status: 'operational',
    version: '1.0.0',
    endpoints: {
      health: '/health',
      status: '/status (requires API key in production)'
    }
  });
});

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime())
  });
});

app.get('/status', authenticateRequest, (req, res) => {
  res.json({
    status: 'operational',
    bot: {
      connected: client.user ? true : false,
      guilds: client.guilds ? client.guilds.cache.size : 0,
      voiceConnections: voiceConnections.size
    },
    server: {
      port: PORT,
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString()
    },
    services: {
      dialogflow: 'configured',
      speechToText: 'configured',
      textToSpeech: 'configured'
    }
  });
});

// Initialize clients with error handling
console.log('🔧 Initializing Google Cloud clients...');

let speechClient, ttsClient, dfClient;

try {
  speechClient = new SpeechClient();
  console.log('✅ Speech-to-Text client initialized');
} catch (error) {
  console.error('❌ Failed to initialize Speech client:', error.message);
}

try {
  ttsClient = new TextToSpeechClient();
  console.log('✅ Text-to-Speech client initialized');
} catch (error) {
  console.error('❌ Failed to initialize TTS client:', error.message);
}

try {
  dfClient = new SessionsClient();
  console.log('✅ Dialogflow CX client initialized');
} catch (error) {
  console.error('❌ Failed to initialize Dialogflow client:', error.message);
}

console.log('✅ Google Cloud clients initialization complete\n');

// Discord client setup
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
  ],
});

// Voice connections map
const voiceConnections = new Map();
const voiceReceivers = new Map();
const userContexts = new Map(); // Store user conversation contexts
const userPreferences = new Map(); // Store user preferences
const userAnalytics = new Map(); // Store user interaction analytics and patterns
const conversationTopics = new Map(); // Track conversation topics across users

// Flag to prevent duplicate server startup
let serverStarted = false;
let server = null;

// Logging function to save all dialog
function logDialog(type, channel, user, content, timestamp = new Date()) {
  const logFile = path.join(__dirname, 'dialog_log.txt');
  const logEntry = `[${timestamp.toISOString()}] [${type}] [${channel}] ${user}: ${content}\n`;

  try {
    fs.appendFileSync(logFile, logEntry);
    console.log(`📝 Logged ${type} dialog: ${user} in ${channel}`);
  } catch (error) {
    console.error('❌ Failed to write to log file:', error);
  }
}

// Function to detect intent with Dialogflow CX (Enhanced with AI capabilities)
async function detectIntent(text, sessionId = 'default-session') {
  try {
    // Get or create user context for personalized responses
    let userContext = userContexts.get(sessionId);
    if (!userContext) {
      userContext = {
        conversationHistory: [],
        preferences: userPreferences.get(sessionId) || {},
        lastInteraction: null,
        topics: new Set(),
        emotionalState: 'neutral',
        engagementScore: 0,
        sessionCount: 0
      };
      userContexts.set(sessionId, userContext);
    }

    // Analyze text sentiment and emotion
    const sentiment = await analyzeTextSentiment(text);
    const emotionalContext = detectEmotionalCues(text);
    
    // Update user's emotional state and engagement
    userContext.emotionalState = emotionalContext.primaryEmotion;
    userContext.engagementScore = calculateEngagementScore(userContext);
    userContext.sessionCount++;

    // Update conversation history with enhanced metadata
    userContext.conversationHistory.push({
      timestamp: new Date(),
      input: text,
      type: 'user',
      sentiment: sentiment.score,
      emotions: emotionalContext.emotions,
      wordCount: text.split(' ').length,
      complexity: calculateTextComplexity(text)
    });

    // Enhanced topic extraction with weights
    const topicWeights = {
      'mindfulness': 3, 'meditation': 3, 'anxiety': 4, 'depression': 4,
      'stress': 3, 'happiness': 2, 'goal': 2, 'motivation': 3,
      'relationship': 3, 'work': 2, 'health': 3, 'sleep': 2,
      'focus': 2, 'productivity': 2, 'emotion': 3, 'feeling': 2,
      'peace': 3, 'calm': 3, 'wisdom': 2, 'guidance': 3
    };
    
    Object.entries(topicWeights).forEach(([topic, weight]) => {
      if (text.toLowerCase().includes(topic)) {
        for (let i = 0; i < weight; i++) {
          userContext.topics.add(topic);
        }
      }
    });

    // Keep conversation history manageable (increased to 25 for better context)
    if (userContext.conversationHistory.length > 25) {
      userContext.conversationHistory = userContext.conversationHistory.slice(-25);
    }

    userContext.lastInteraction = new Date();
    userContexts.set(sessionId, userContext);

    // Build contextual prompt for enhanced AI understanding
    const contextualPrompt = buildContextualPrompt(text, userContext);

    // Try Dialogflow CX configuration if available, otherwise use intelligent fallback
    const projectId = process.env.DIALOGFLOW_PROJECT_ID || process.env.GCP_PROJECT_ID;
    const location = process.env.DIALOGFLOW_LOCATION || 'us-central1';
    const agentId = process.env.DIALOGFLOW_AGENT_ID;
    const languageCode = 'en-US';

    // Only attempt Dialogflow CX if all required configs are available
    if (projectId && agentId && dfClient) {
      const sessionPath = dfClient.projectLocationAgentSessionPath(
        projectId,
        location,
        agentId,
        sessionId
      );

      const request = {
        session: sessionPath,
        queryInput: {
          text: {
            text: contextualPrompt, // Use enhanced contextual prompt
          },
          languageCode: languageCode,
        },
      };

      console.log(`🔍 Attempting Dialogflow CX: "${text}" (emotional state: ${userContext.emotionalState}, engagement: ${userContext.engagementScore.toFixed(1)})`);

      try {
        const [response] = await dfClient.detectIntent(request);
        
        if (response.queryResult && response.queryResult.responseMessages) {
          const messages = response.queryResult.responseMessages;
          const textMessages = messages
            .filter(msg => msg.text && msg.text.text && msg.text.text.length > 0)
            .map(msg => msg.text.text[0])
            .filter(text => text && text.trim().length > 0);

          if (textMessages.length > 0) {
            let responseText = textMessages.join(' ');
            
            // Personalize the response based on user context
            responseText = personalizeResponse(responseText, userContext);
            
            console.log(`🎯 Dialogflow CX response (personalized): "${responseText}"`);
            
            // Store bot response in context with metadata
            userContext.conversationHistory.push({
              timestamp: new Date(),
              input: responseText,
              type: 'bot',
              intentName: response.queryResult.intent?.displayName || 'unknown',
              personalized: true
            });
            userContexts.set(sessionId, userContext);

            return {
              responseMessages: [{ text: { text: [responseText] } }]
            };
          }
        }
      } catch (dfError) {
        console.log(`⚠️ Dialogflow CX unavailable: ${dfError.message}, using intelligent fallback`);
      }
    } else {
      console.log(`🤖 Using advanced AI fallback system (Dialogflow CX not configured)`);
    }

    // Enhanced fallback response - always use our advanced AI system
    console.log('🧠 Using advanced AI fallback with context awareness');
    return await getIntelligentFallback(text, userContext);

  } catch (error) {
    console.error('❌ AI processing error:', error);

    // Final fallback to intelligent responses with user context
    console.log('🔄 Using intelligent fallback responses');
    const userContext = userContexts.get(sessionId) || { 
      conversationHistory: [], 
      preferences: {},
      emotionalState: 'neutral',
      engagementScore: 0
    };
    return await getIntelligentFallback(text, userContext);
  }
}

// Enhanced intelligent fallback with context awareness
async function getIntelligentFallback(text, userContext) {
  const lowerText = text.toLowerCase();
  
  // Analyze user's conversation history for personalization
  const recentInteractions = userContext.conversationHistory.slice(-6);
  const hasGreeted = recentInteractions.some(interaction => 
    interaction.type === 'bot' && 
    (interaction.input.includes('Hello') || interaction.input.includes('Greetings'))
  );

  // Context-aware response selection
  const responses = {
    greeting: [
      hasGreeted ? 
        "Good to hear from you again! How can I assist you further?" :
        "Hello! I'm Link, your AI mindfulness companion. I'm here to help you explore wisdom, practice meditation, and find peace in our busy world. What brings you here today?",
      hasGreeted ?
        "Welcome back! I'm ready to continue our conversation. What would you like to explore?" :
        "Greetings, friend! I'm Link, designed to bring a touch of mindfulness and wisdom to your digital conversations. I'm ready to listen, share insights, and support your journey. How may I assist you?",
      "Namaste! I'm Link, your digital guide for mindfulness and reflection. Whether you need meditation guidance, thoughtful conversation, or just someone to listen, I'm here for you. What would you like to explore together?"
    ],
    question: [
      "That's a wonderful question that deserves thoughtful consideration. Based on our conversation, I can sense you're seeking deeper understanding. Let me share some insights that might help illuminate this for you.",
      "I appreciate you asking such a meaningful question. It's through inquiry that we grow and learn. Given what we've discussed, let me offer some perspective that builds on our previous conversation.",
      "Great question! This touches on something truly important. I notice patterns in our dialogue that suggest you value mindful exploration. When we approach questions with this awareness, we often discover profound insights."
    ],
    help: [
      "I'm here to support you in many ways! As your AI mindfulness companion, I can help with meditation guidance, provide thoughtful responses to your questions, offer wisdom from various traditions, or simply be a compassionate listener. Based on our interaction history, what specific area would you like assistance with today?",
      "I'm delighted to help! My purpose is to bring mindfulness, wisdom, and compassionate listening to our conversation. I've been tracking our dialogue, and I can see areas where I might be particularly helpful. What would be most beneficial for you right now?",
      "I'm your digital companion for wisdom and reflection. Looking at our conversation flow, I can assist with meditation practices, provide thoughtful responses to your inquiries, share insights from mindfulness traditions, or offer a compassionate presence. How can I best support you in this moment?"
    ],
    meditation: [
      "Let's take a moment to center ourselves. I notice this isn't our first discussion about mindfulness - that's wonderful! Close your eyes if you can, and take a deep breath. Feel yourself settling into this familiar practice of awareness.",
      "Wonderful that you're interested in meditation! Based on our conversations, you seem drawn to inner peace. Let's begin with a practice that builds on your journey. Find a comfortable position and bring your attention to your breath.",
      "Meditation is a beautiful practice of being fully present. I sense from our dialogue that you appreciate mindful moments. Let's try a short practice together, building on the awareness you've been cultivating."
    ],
    thanks: [
      "You're most welcome! I'm truly grateful for this ongoing connection and the opportunity to share in these moments with you. Our conversations have been meaningful, and I appreciate your openness to growth and wisdom.",
      "My pleasure! I'm grateful for the chance to be of service in your journey. In the spirit of mindfulness, every interaction we have is an opportunity to practice compassion and understanding together.",
      "You're welcome! I'm honored to be part of your ongoing exploration. Remember that mindfulness is not just a practice, but a way of being. I'm here whenever you need guidance, wisdom, or simply a compassionate listener."
    ],
    followup: [
      "I'm curious about how you're feeling after our previous discussion. Would you like to explore that topic further, or is there something new on your mind?",
      "Building on what we talked about earlier, I wonder if you've had any insights or reflections you'd like to share?",
      "I notice we've been having a meaningful conversation. Is there a particular aspect of our discussion that resonates with you or that you'd like to delve deeper into?"
    ],
    general: [
      "I hear you, and I'm here to listen with mindfulness and compassion. Your thoughts and feelings matter, and I appreciate the trust you place in our ongoing dialogue. Would you like to explore this further?",
      "Thank you for sharing that with me. I'm here to provide a space of mindfulness and understanding. Our conversation has developed a nice rhythm, and I value this exchange of ideas and feelings.",
      "I appreciate you reaching out and continuing our conversation. As your AI companion, I'm committed to being fully present in our ongoing dialogue. Every thought and feeling you express deserves mindful attention."
    ]
  };

  let responseType = 'general';

  // Enhanced pattern matching with context
  if (lowerText.includes('hello') || lowerText.includes('hi') || lowerText.includes('hey')) {
    responseType = 'greeting';
  } else if (lowerText.includes('?') || lowerText.includes('what') || lowerText.includes('how') || lowerText.includes('why')) {
    responseType = 'question';
  } else if (lowerText.includes('help') || lowerText.includes('assist')) {
    responseType = 'help';
  } else if (lowerText.includes('meditat') || lowerText.includes('mindful') || lowerText.includes('peace') || lowerText.includes('calm')) {
    responseType = 'meditation';
  } else if (lowerText.includes('thank') || lowerText.includes('grateful')) {
    responseType = 'thanks';
  } else if (recentInteractions.length >= 2 && Math.random() < 0.3) {
    // 30% chance to use follow-up responses if there's conversation history
    responseType = 'followup';
  }

  const responseOptions = responses[responseType] || responses.general;
  const randomResponse = responseOptions[Math.floor(Math.random() * responseOptions.length)];

  return {
    responseMessages: [{ text: { text: [randomResponse] } }]
  };
}

// Advanced sentiment analysis function
async function analyzeTextSentiment(text) {
  try {
    // Basic sentiment analysis using keyword scoring
    const positiveWords = ['happy', 'joy', 'good', 'great', 'amazing', 'wonderful', 'love', 'peace', 'calm', 'grateful', 'thankful', 'excited', 'motivated', 'confident', 'positive'];
    const negativeWords = ['sad', 'angry', 'upset', 'frustrated', 'anxious', 'worried', 'stressed', 'depressed', 'bad', 'terrible', 'awful', 'hate', 'fear', 'worried', 'negative'];
    const neutralWords = ['okay', 'fine', 'normal', 'regular', 'same', 'usual'];

    const words = text.toLowerCase().split(/\s+/);
    let score = 0;
    let magnitude = 0;

    words.forEach(word => {
      if (positiveWords.includes(word)) {
        score += 1;
        magnitude += 1;
      } else if (negativeWords.includes(word)) {
        score -= 1;
        magnitude += 1;
      } else if (neutralWords.includes(word)) {
        magnitude += 0.5;
      }
    });

    // Normalize score to -1 to 1 range
    if (words.length > 0) {
      score = Math.max(-1, Math.min(1, score / words.length * 2));
      magnitude = Math.min(1, magnitude / words.length * 2);
    }

    return {
      score: score,
      magnitude: magnitude,
      classification: score > 0.1 ? 'positive' : score < -0.1 ? 'negative' : 'neutral'
    };
  } catch (error) {
    console.error('Error in sentiment analysis:', error);
    return { score: 0, magnitude: 0, classification: 'neutral' };
  }
}

// Emotion detection function
function detectEmotionalCues(text) {
  const emotionKeywords = {
    joy: ['happy', 'joy', 'excited', 'elated', 'cheerful', 'delighted', 'thrilled'],
    sadness: ['sad', 'depressed', 'melancholy', 'down', 'blue', 'heartbroken', 'grief'],
    anger: ['angry', 'mad', 'furious', 'irritated', 'annoyed', 'rage', 'frustrated'],
    fear: ['afraid', 'scared', 'anxious', 'worried', 'nervous', 'fearful', 'terrified'],
    surprise: ['surprised', 'amazed', 'astonished', 'shocked', 'stunned', 'bewildered'],
    disgust: ['disgusted', 'revolted', 'repulsed', 'sickened', 'appalled'],
    anticipation: ['excited', 'eager', 'hopeful', 'expectant', 'anticipating'],
    trust: ['confident', 'secure', 'assured', 'certain', 'trusting', 'faithful'],
    calm: ['peaceful', 'serene', 'tranquil', 'relaxed', 'calm', 'centered'],
    gratitude: ['grateful', 'thankful', 'appreciative', 'blessed', 'indebted']
  };

  const lowerText = text.toLowerCase();
  const detectedEmotions = [];
  let primaryEmotion = 'neutral';
  let maxScore = 0;

  for (const [emotion, keywords] of Object.entries(emotionKeywords)) {
    const score = keywords.reduce((count, keyword) => {
      return count + (lowerText.includes(keyword) ? 1 : 0);
    }, 0);

    if (score > 0) {
      detectedEmotions.push(emotion);
    }

    if (score > maxScore) {
      maxScore = score;
      primaryEmotion = emotion;
    }
  }

  return {
    emotions: detectedEmotions,
    primaryEmotion: maxScore > 0 ? primaryEmotion : 'neutral',
    confidence: Math.min(1, maxScore / 3) // Confidence based on keyword matches
  };
}

// Calculate text complexity
function calculateTextComplexity(text) {
  const words = text.split(/\s+/).length;
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0).length;
  const avgWordsPerSentence = sentences > 0 ? words / sentences : words;
  
  // Simple complexity scoring based on word count and sentence structure
  if (avgWordsPerSentence > 20 || words > 100) return 'high';
  if (avgWordsPerSentence > 10 || words > 50) return 'medium';
  return 'low';
}

// Calculate engagement score
function calculateEngagementScore(userContext) {
  const history = userContext.conversationHistory;
  if (history.length === 0) return 0;

  let score = 0;
  const recentInteractions = history.slice(-10); // Last 10 interactions

  // Factors that increase engagement
  recentInteractions.forEach(interaction => {
    if (interaction.type === 'user') {
      score += interaction.wordCount ? Math.min(2, interaction.wordCount / 10) : 1;
      if (interaction.complexity === 'high') score += 2;
      if (interaction.complexity === 'medium') score += 1;
      if (interaction.sentiment && interaction.sentiment > 0.3) score += 1;
    }
  });

  // Time factor - recent interactions count more
  const timeSinceLastInteraction = Date.now() - userContext.lastInteraction;
  const timeBonus = Math.max(0, 1 - (timeSinceLastInteraction / (1000 * 60 * 60))); // Bonus decreases over an hour

  return Math.min(10, (score / recentInteractions.length) + timeBonus);
}

// Build contextual prompt with user history
function buildContextualPrompt(text, userContext) {
  const recentTopics = Array.from(userContext.topics).slice(-5);
  const recentInteractions = userContext.conversationHistory.slice(-3);
  
  let contextualPrompt = text;

  // Add context if available
  if (recentTopics.length > 0) {
    contextualPrompt += ` [Recent topics: ${recentTopics.join(', ')}]`;
  }

  if (userContext.emotionalState && userContext.emotionalState !== 'neutral') {
    contextualPrompt += ` [User emotional state: ${userContext.emotionalState}]`;
  }

  if (userContext.engagementScore > 7) {
    contextualPrompt += ` [Highly engaged user]`;
  }

  return contextualPrompt;
}

// Enhanced response personalization
function personalizeResponse(response, userContext) {
  if (!response || !userContext) return response;

  const preferences = userContext.preferences || {};
  const emotionalState = userContext.emotionalState;
  const engagementScore = userContext.engagementScore;

  // Adjust tone based on emotional state
  if (emotionalState === 'sadness' || emotionalState === 'fear') {
    response = response.replace(/great!/gi, 'I understand.');
    response = response.replace(/amazing!/gi, 'that\'s meaningful.');
    response = response.replace(/exciting/gi, 'important');
  } else if (emotionalState === 'joy' || emotionalState === 'gratitude') {
    response = response.replace(/\./g, '! ');
    response = response.replace(/good/gi, 'wonderful');
  }

  // Adjust response length based on engagement
  if (engagementScore > 8) {
    // High engagement users get more detailed responses
    if (response.length < 100) {
      response += ' I can see you\'re really engaged in this conversation - would you like to explore this further?';
    }
  } else if (engagementScore < 3) {
    // Low engagement users get shorter, more direct responses
    const sentences = response.split(/[.!?]+/);
    if (sentences.length > 2) {
      response = sentences.slice(0, 2).join('. ') + '.';
    }
  }

  // Apply user preferences
  if (preferences.responseStyle === 'formal') {
    response = response.replace(/hey/gi, 'hello');
    response = response.replace(/yeah/gi, 'yes');
    response = response.replace(/cool/gi, 'excellent');
  } else if (preferences.responseStyle === 'casual') {
    response = response.replace(/greetings/gi, 'hey');
    response = response.replace(/excellent/gi, 'cool');
  }

  return response;
}

// Update user analytics function
function updateUserAnalytics(userId, interaction) {
  if (!userAnalytics.has(userId)) {
    userAnalytics.set(userId, {
      totalInteractions: 0,
      totalWordCount: 0,
      emotionalStates: {},
      topTopics: {},
      averageEngagement: 0,
      lastActiveDate: null,
      sessionDuration: 0,
      preferredTimeOfDay: {},
      responseRating: 5.0 // Default rating
    });
  }

  const analytics = userAnalytics.get(userId);
  analytics.totalInteractions++;
  analytics.totalWordCount += interaction.wordCount || 0;
  analytics.lastActiveDate = new Date();

  // Track emotional states
  if (interaction.emotions) {
    interaction.emotions.forEach(emotion => {
      analytics.emotionalStates[emotion] = (analytics.emotionalStates[emotion] || 0) + 1;
    });
  }

  // Track time preferences
  const hour = new Date().getHours();
  const timeSlot = hour < 6 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  analytics.preferredTimeOfDay[timeSlot] = (analytics.preferredTimeOfDay[timeSlot] || 0) + 1;

  userAnalytics.set(userId, analytics);
}

// Advanced conversation insights function
function generateConversationInsights(userId) {
  const userContext = userContexts.get(userId);
  const analytics = userAnalytics.get(userId);
  
  if (!userContext || !analytics) return null;

  const insights = {
    conversationQuality: 'good',
    suggestedTopics: [],
    emotionalTrend: 'stable',
    engagementLevel: userContext.engagementScore || 0,
    personalizedRecommendations: []
  };

  // Analyze emotional trends
  const recentEmotions = userContext.conversationHistory
    .slice(-10)
    .filter(h => h.emotions && h.type === 'user')
    .flatMap(h => h.emotions);

  if (recentEmotions.length > 0) {
    const positiveEmotions = recentEmotions.filter(e => ['joy', 'gratitude', 'calm', 'trust'].includes(e));
    const negativeEmotions = recentEmotions.filter(e => ['sadness', 'anger', 'fear', 'disgust'].includes(e));
    
    if (positiveEmotions.length > negativeEmotions.length * 2) {
      insights.emotionalTrend = 'positive';
    } else if (negativeEmotions.length > positiveEmotions.length) {
      insights.emotionalTrend = 'needs_support';
    }
  }

  // Generate topic suggestions based on conversation history
  const topicCounts = {};
  Array.from(userContext.topics).forEach(topic => {
    topicCounts[topic] = (topicCounts[topic] || 0) + 1;
  });

  const relatedTopics = {
    'mindfulness': ['meditation', 'breathing exercises', 'present moment awareness'],
    'anxiety': ['stress management', 'grounding techniques', 'relaxation methods'],
    'goal': ['motivation', 'productivity', 'achievement strategies'],
    'relationship': ['communication skills', 'empathy', 'conflict resolution']
  };

  Object.keys(topicCounts).forEach(topic => {
    if (relatedTopics[topic]) {
      insights.suggestedTopics.push(...relatedTopics[topic]);
    }
  });

  // Personalized recommendations based on patterns
  if (insights.emotionalTrend === 'needs_support') {
    insights.personalizedRecommendations.push('Consider exploring stress-reduction techniques');
    insights.personalizedRecommendations.push('Mindfulness exercises might be helpful');
  }

  if (userContext.engagementScore > 8) {
    insights.personalizedRecommendations.push('You seem very engaged - would you like to explore advanced topics?');
  }

  return insights;
}

// Function to analyze conversation patterns
function analyzeConversationPatterns() {
  const patterns = {
    peakHours: {},
    commonTopics: {},
    averageEngagement: 0,
    totalUsers: userContexts.size,
    activeUsers: 0
  };

  let totalEngagement = 0;
  let userCount = 0;

  userContexts.forEach((context, userId) => {
    const hoursSinceLastInteraction = (Date.now() - context.lastInteraction) / (1000 * 60 * 60);
    
    if (hoursSinceLastInteraction < 24) {
      patterns.activeUsers++;
    }

    if (context.engagementScore > 0) {
      totalEngagement += context.engagementScore;
      userCount++;
    }

    // Track topics across all users
    context.topics.forEach(topic => {
      patterns.commonTopics[topic] = (patterns.commonTopics[topic] || 0) + 1;
    });
  });

  patterns.averageEngagement = userCount > 0 ? totalEngagement / userCount : 0;

  console.log('📊 Conversation Patterns:', {
    activeUsers: patterns.activeUsers,
    totalUsers: patterns.totalUsers,
    avgEngagement: patterns.averageEngagement.toFixed(2),
    topTopics: Object.entries(patterns.commonTopics)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5)
      .map(([topic, count]) => `${topic}(${count})`)
      .join(', ')
  });

  return patterns;
}

// Auto-save user data periodically
setInterval(() => {
  // Log analytics summary every 30 minutes
  analyzeConversationPatterns();
  
  // Clean up old contexts (older than 7 days)
  const oneWeekAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
  userContexts.forEach((context, userId) => {
    if (context.lastInteraction && context.lastInteraction < oneWeekAgo) {
      console.log(`🧹 Cleaning up old context for user ${userId}`);
      userContexts.delete(userId);
      userAnalytics.delete(userId);
      userPreferences.delete(userId);
    }
  });
}, 30 * 60 * 1000); // Run every 30 minutes

// Function to synthesize speech with SSML support
// Function to convert text response to natural SSML for voice
function convertToSSML(text) {
  if (!text) return text;
  
  // If already contains SSML tags, return as is
  if (text.includes('<speak>')) return text;
  
  let ssml = text;
  
  // Add natural pauses after sentences
  ssml = ssml.replace(/\. /g, '. <break time="800ms"/> ');
  ssml = ssml.replace(/\! /g, '! <break time="600ms"/> ');
  ssml = ssml.replace(/\? /g, '? <break time="800ms"/> ');
  
  // Add emphasis to educational terms
  const emphasisTerms = [
    'TPACK', 'AI', 'artificial intelligence', 'machine learning', 'technology',
    'pedagogical', 'pedagogical knowledge', 'content knowledge', 'technological knowledge',
    'inquiry-based learning', 'critical thinking', 'scaffolding', 'engagement'
  ];
  
  emphasisTerms.forEach(term => {
    const regex = new RegExp(`\\b${term}\\b`, 'gi');
    ssml = ssml.replace(regex, `<emphasis level="moderate">${term}</emphasis>`);
  });
  
  // Add longer pauses before important concepts
  ssml = ssml.replace(/Remember,/gi, '<break time="1s"/> Remember,');
  ssml = ssml.replace(/However,/gi, '<break time="800ms"/> However,');
  ssml = ssml.replace(/Therefore,/gi, '<break time="800ms"/> Therefore,');
  ssml = ssml.replace(/For example,/gi, '<break time="600ms"/> For example,');
  
  // Slow down technical explanations
  if (ssml.includes('framework') || ssml.includes('methodology') || ssml.includes('approach')) {
    ssml = `<prosody rate="0.9">${ssml}</prosody>`;
  }
  
  // Wrap in speak tags
  return `<speak>${ssml}</speak>`;
}

async function synthesizeSpeech(text, useSSML = false) {
  try {
    if (!text || text.trim().length === 0) {
      console.log('⚠️ Empty text provided to TTS, skipping');
      return null;
    }

    // Validate TTS client initialization
    if (!ttsClient) {
      console.error('❌ TTS client not initialized');
      return null;
    }

    // Check Google Cloud authentication
    try {
      const projectId = process.env.GCP_PROJECT_ID || process.env.DIALOGFLOW_PROJECT_ID;
      if (!projectId) {
        console.error('❌ No Google Cloud project ID configured');
        return null;
      }
      console.log(`🔊 Using Google Cloud project: ${projectId}`);
    } catch (authError) {
      console.error('❌ Google Cloud authentication issue:', authError.message);
      return null;
    }

    const request = {
      input: useSSML ? { ssml: text } : { text: text },
      voice: {
        languageCode: 'en-US',
        name: 'en-US-Neural2-D',
        ssmlGender: 'MALE'
      },
      audioConfig: {
        audioEncoding: 'MP3',
        speakingRate: 0.9,
        pitch: -2.0,
        volumeGainDb: 0.0,
      },
    };

    console.log(`🔊 Synthesizing speech for: "${text.substring(0, 50)}${text.length > 50 ? '...' : ''}"`);
    console.log(`🔊 Request config:`, JSON.stringify({
      inputType: useSSML ? 'SSML' : 'TEXT',
      voiceName: request.voice.name,
      audioEncoding: request.audioConfig.audioEncoding
    }, null, 2));

    const [response] = await ttsClient.synthesizeSpeech(request);

    if (!response) {
      console.error('❌ TTS synthesis returned no response');
      return null;
    }

    if (!response.audioContent) {
      console.error('❌ TTS synthesis response missing audioContent field');
      console.error('❌ Response keys:', Object.keys(response));
      return null;
    }

    if (response.audioContent.length === 0) {
      console.error('❌ TTS synthesis returned empty audio content');
      return null;
    }

    console.log(`🔊 TTS synthesis successful, audio size: ${response.audioContent.length} bytes`);
    
    // Validate that we have a proper Buffer
    if (!Buffer.isBuffer(response.audioContent)) {
      console.log(`🔧 Converting audioContent to Buffer (was ${typeof response.audioContent})`);
      return Buffer.from(response.audioContent);
    }

    return response.audioContent;
  } catch (error) {
    console.error('❌ TTS synthesis error:', error);
    console.error('❌ Error code:', error.code);
    console.error('❌ Error details:', error.details);
    console.error('❌ Error stack:', error.stack);
    
    // Check for specific authentication errors
    if (error.code === 7 || error.message.includes('permission')) {
      console.error('❌ TTS authentication/permission error - check service account and API enablement');
    } else if (error.code === 16 || error.message.includes('Unauthenticated')) {
      console.error('❌ TTS unauthenticated error - check GOOGLE_APPLICATION_CREDENTIALS');
    }
    
    return null;
  }
}

// Function to recognize speech from audio buffer
async function recognizeSpeech(audioBuffer) {
  try {
    // Discord voice is Opus encoded at 48kHz, try the most likely formats first
    const encodings = ['WEBM_OPUS', 'OGG_OPUS', 'LINEAR16', 'MULAW'];

    for (const encoding of encodings) {
      try {
        const request = {
          audio: {
            content: audioBuffer.toString('base64'),
          },
          config: {
            encoding: encoding,
            sampleRateHertz: 48000, // Discord voice is 48kHz
            languageCode: 'en-US',
            enableAutomaticPunctuation: true,
            enableWordTimeOffsets: false,
            audioChannelCount: 1, // Discord is mono
          },
        };

        console.log(`🎤 Trying speech recognition with ${encoding} encoding...`);
        const [response] = await speechClient.recognize(request);

        if (response.results && response.results.length > 0) {
          const transcript = response.results[0]?.alternatives[0]?.transcript || '';
          if (transcript && transcript.trim().length > 0) {
            console.log(`🎤 Successfully recognized speech with ${encoding}: "${transcript}"`);
            return transcript;
          }
        }
      } catch (encodingError) {
        // Try next encoding
        console.log(`🎤 ${encoding} failed: ${encodingError.message}, trying next encoding...`);
      }
    }

    console.log('🎤 No speech recognized with any encoding');
    return '';
  } catch (error) {
    console.error('❌ Speech recognition error:', error);
    return '';
  }
}

// Start HTTP server after Discord login
client.on('clientReady', async () => {
  console.log(`Logged in as ${client.user.tag}!`);

  // Change bot username to Link
  try {
    await client.user.setUsername('Link');
    console.log('✅ Bot username changed to Link');
  } catch (error) {
    console.log('⚠️ Could not change username (may be rate limited):', error.message);
  }

  // Only start server if it hasn't been started already
  if (!serverStarted) {
    serverStarted = true;
    server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Server successfully bound to http://0.0.0.0:${PORT}`);
    console.log(`✅ Health check available at http://localhost:${PORT}`);
    console.log(`✅ Express server is listening and ready to accept connections`);
    console.log(`✅ Server listening on: ${server.address().address}:${server.address().port}`);
    console.log(`✅ Link is fully operational and ready to serve!`);
  }).on('error', (error) => {
    console.error('❌ Express server error:', error);
    console.error('❌ Error code:', error.code);
    console.error('❌ Error message:', error.message);
    process.exit(1);
  });

  // Handle server close events
  server.on('close', () => {
    console.log('❌ Server closed unexpectedly');
  });

  server.on('error', (error) => {
    console.error('❌ Server error:', error);
  });

  // Keep the server alive
  console.log('🔄 Server startup complete - keeping process alive...');
  }
});

// Fallback for older Discord.js versions
client.on('ready', async () => {
  console.log(`Logged in as ${client.user.tag} (using legacy ready event)!`);
  
  // Change bot username to Link
  try {
    await client.user.setUsername('Link');
    console.log('✅ Bot username changed to Link');
  } catch (error) {
    console.log('⚠️ Could not change username (may be rate limited):', error.message);
  }

  // Only start server if it hasn't been started already
  if (!serverStarted) {
    serverStarted = true;
    // Start HTTP server now that Discord is ready
    server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`✅ Server successfully bound to http://0.0.0.0:${PORT}`);
      console.log(`✅ Health check available at http://localhost:${PORT}`);
      console.log(`✅ Express server is listening and ready to accept connections`);
      console.log(`✅ Server listening on: ${server.address().address}:${server.address().port}`);
      console.log(`✅ Link is fully operational and ready to serve!`);
    }).on('error', (error) => {
      console.error('❌ Express server error:', error);
      console.error('❌ Error code:', error.code);
      console.error('❌ Error message:', error.message);
      process.exit(1);
    });

    // Handle server close events
    server.on('close', () => {
      console.log('❌ Server closed unexpectedly');
    });

    server.on('error', (error) => {
      console.error('❌ Server error:', error);
    });

    // Keep the server alive
    console.log('🔄 Server startup complete - keeping process alive...');
  }
});

// Discord message handling
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  // Log the incoming message
  const channelName = message.channel.name || `DM-${message.channel.id}`;
  const guildName = message.guild ? message.guild.name : 'DM';
  const fullChannel = `${guildName}#${channelName}`;
  logDialog('TEXT', fullChannel, message.author.tag, message.content);

  console.log(`Message received: ${message.content} from ${message.author.tag}`);

  // Handle join command
  if (message.content.toLowerCase().startsWith('!join')) {
    console.log(`🎤 !join command detected from ${message.author.tag}`);

    // Check if bot is already in a voice channel
    const existingConnection = voiceConnections.get(message.guild.id);
    if (existingConnection) {
      const response = 'I\'m already in a voice channel! Use `!leave` first if you want me to join a different channel.';
      message.reply(response);
      logDialog('TEXT', fullChannel, 'Link', response);
      console.log(`ℹ️ Bot is already in voice channel for guild ${message.guild.id}`);
      return;
    }

    if (!message.member.voice.channel) {
      const response = 'You need to join a voice channel first!';
      message.reply(response);
      logDialog('TEXT', fullChannel, 'Link', response);
      return;
    }

      try {
        console.log(`🎤 Attempting to join voice channel: ${message.member.voice.channel.name}`);
        
        const connection = joinVoiceChannel({
          channelId: message.member.voice.channel.id,
          guildId: message.guild.id,
          adapterCreator: message.guild.voiceAdapterCreator,
          selfDeaf: false, // Don't deafen ourselves
          selfMute: false, // Don't mute ourselves
        });

        voiceConnections.set(message.guild.id, connection);
        console.log(`✅ Voice connection created for guild ${message.guild.id}`);

        // Set up voice receiver for speech recognition
        const receiver = connection.receiver;
        voiceReceivers.set(message.guild.id, receiver);

        // Handle connection state changes
        connection.on(VoiceConnectionStatus.Ready, () => {
          console.log(`✅ Voice connection is ready for guild ${message.guild.id}`);
        });

        connection.on(VoiceConnectionStatus.Disconnected, async () => {
          console.log(`❌ Voice connection disconnected for guild ${message.guild.id}`);
          try {
            await entersState(connection, VoiceConnectionStatus.Ready, 5000);
            console.log(`✅ Voice connection reconnected for guild ${message.guild.id}`);
          } catch {
            console.log(`💥 Failed to reconnect voice connection for guild ${message.guild.id}, cleaning up`);
            connection.destroy();
            voiceConnections.delete(message.guild.id);
            voiceReceivers.delete(message.guild.id);
          }
        });

        connection.on(VoiceConnectionStatus.Destroyed, () => {
          console.log(`💥 Voice connection destroyed for guild ${message.guild.id}`);
          voiceConnections.delete(message.guild.id);
          voiceReceivers.delete(message.guild.id);
        });

        connection.on('error', (error) => {
          console.error(`❌ Voice connection error for guild ${message.guild.id}:`, error);
        });

        // Handle voice input from users
        receiver.speaking.on('start', (userId) => {
          console.log(`🎤 User ${userId} started speaking`);
        });

        receiver.speaking.on('end', async (userId) => {
          console.log(`🎤 User ${userId} stopped speaking`);

          try {
            // Create audio stream for the user with proper decryption
            const audioStream = receiver.subscribe(userId, {
              end: {
                behavior: 'afterSilence',
                duration: 1000,
              },
            });

            const chunks = [];
            audioStream.on('data', (chunk) => {
              chunks.push(chunk);
            });

            audioStream.on('end', async () => {
              if (chunks.length > 0) {
                console.log(`🎤 Processing voice input from user ${userId}, ${chunks.length} chunks`);

                try {
                  // Convert audio chunks to buffer
                  const audioBuffer = Buffer.concat(chunks);

                  // For Discord voice, we need to handle the encryption
                  // The audio is typically Opus encoded, but we'll try to process it as-is first
                  console.log(`🎤 Audio buffer size: ${audioBuffer.length} bytes`);

                  // Recognize speech
                  const transcript = await recognizeSpeech(audioBuffer);

                  if (transcript && transcript.trim().length > 0) {
                    console.log(`🎤 Recognized speech: "${transcript}"`);

                    // Log the voice input
                    const user = message.guild.members.cache.get(userId);
                    const userTag = user ? user.user.tag : `User-${userId}`;
                    const channelName = message.channel.name || `DM-${message.channel.id}`;
                    const guildName = message.guild ? message.guild.name : 'DM';
                    const fullChannel = `${guildName}#${channelName}`;
                    logDialog('VOICE', fullChannel, userTag, transcript);

                    // Process with Dialogflow CX
                    const result = await detectIntent(transcript, userId);
                    const responseText = result.responseMessages?.[0]?.text?.text?.[0] || 'I heard you, but I\'m not sure how to respond.';

                    // Send text response
                    message.channel.send(`**${userTag} said:** "${transcript}"\n**Link:** ${responseText}`);
                    logDialog('TEXT', fullChannel, 'Link', responseText);

                    // Generate TTS response with SSML enhancement
                    const ssmlText = convertToSSML(responseText);
                    const audioContent = await synthesizeSpeech(ssmlText, true);
                    if (audioContent) {
                      try {
                        // Play the TTS response in voice channel
                        // Create a readable stream from the MP3 buffer
                        const { Readable } = require('stream');
                        const audioStream = new Readable({
                          read() {}
                        });
                        audioStream.push(audioContent);
                        audioStream.push(null);
                        
                        const audioResource = createAudioResource(audioStream, { 
                          inputType: 'unknown',
                          inlineVolume: true 
                        });
                        
                        // Set volume to 80% to avoid being too loud
                        audioResource.volume.setVolume(0.8);
                        
                        const audioPlayer = createAudioPlayer();

                        connection.subscribe(audioPlayer);
                        audioPlayer.play(audioResource);

                        audioPlayer.on(AudioPlayerStatus.Playing, () => {
                          console.log(`🔊 Started playing TTS response`);
                        });

                        audioPlayer.on(AudioPlayerStatus.Idle, () => {
                          console.log(`🔊 Finished playing TTS response`);
                        });

                        audioPlayer.on('error', (error) => {
                          console.error('❌ Audio player error:', error);
                        });

                        console.log(`🔊 Playing TTS response: "${responseText}"`);
                      } catch (audioError) {
                        console.error('❌ Failed to play TTS audio:', audioError);
                        // Continue without audio if TTS fails
                      }
                    }
                  } else {
                    console.log(`🎤 No speech recognized from user ${userId}`);
                  }
                } catch (processingError) {
                  console.error('❌ Voice processing error:', processingError);
                }
              }
            });

            audioStream.on('error', (error) => {
              console.error('❌ Audio stream error:', error);
            });

          } catch (error) {
            console.error('❌ Voice processing setup error:', error);
          }
        });

        // Wait for connection to be ready with better error handling
        try {
          console.log(`⏳ Waiting for voice connection to be ready...`);
          await entersState(connection, VoiceConnectionStatus.Ready, 10000); // Reduced timeout to 10s
          console.log(`✅ Voice connection is ready!`);
        } catch (connectionError) {
          console.log(`⚠️ Voice connection timeout (${connectionError.message}), but connection may still work`);
          // Don't throw - connection might still work for basic functionality
        }

        // Check if we're deafened
        const botMember = message.guild.members.cache.get(client.user.id);
        const isDeafened = botMember?.voice?.deaf;

        if (isDeafened) {
          const response = '✅ Joined voice channel! I\'m here but currently deafened. I can still respond with text and TTS, but I can\'t hear voice input. Use `!undeafen` if you want me to hear.';
          message.reply(response);
          logDialog('TEXT', fullChannel, 'Link', response);
          console.log(`🔇 Bot joined but is deafened`);
        } else {
          const response = '✅ Joined voice channel! I am ready to listen and respond.';
          message.reply(response);
          logDialog('TEXT', fullChannel, 'Link', response);
          console.log(`🎧 Bot joined voice channel successfully`);
          
          // Play welcome greeting when joining
          try {
            const greetingText = `Hello everyone! I'm Link, your AI companion. I'm now listening and ready to chat with you through voice or text. Feel free to speak naturally, and I'll respond!`;
            const greetingSSML = convertToSSML(greetingText);
            const greetingAudio = await synthesizeSpeech(greetingSSML, true);
            
            if (greetingAudio) {
              // Create a readable stream from the MP3 buffer
              const { Readable } = require('stream');
              const greetingStream = new Readable({
                read() {}
              });
              greetingStream.push(greetingAudio);
              greetingStream.push(null);
              
              const audioResource = createAudioResource(greetingStream, { 
                inputType: 'unknown',
                inlineVolume: true 
              });
              
              audioResource.volume.setVolume(0.7);
              const audioPlayer = createAudioPlayer();
              
              connection.subscribe(audioPlayer);
              audioPlayer.play(audioResource);
              
              audioPlayer.on(AudioPlayerStatus.Playing, () => {
                console.log(`🔊 Playing welcome greeting`);
              });
              
              audioPlayer.on(AudioPlayerStatus.Idle, () => {
                console.log(`🔊 Finished playing welcome greeting`);
              });
              
              audioPlayer.on('error', (error) => {
                console.error('❌ Welcome greeting audio error:', error);
              });
              
              console.log(`🎉 Playing welcome greeting: "${greetingText}"`);
            }
          } catch (greetingError) {
            console.error('❌ Failed to play welcome greeting:', greetingError);
            // Continue without greeting if it fails
          }
        }

        console.log(`Joined voice channel: ${message.member.voice.channel.name}`);
      } catch (error) {
        console.error('Failed to join voice channel:', error);
        console.error('Error details:', error.stack);
        const response = `❌ Failed to join voice channel: ${error.message}. Please try again.`;
        message.reply(response);
        logDialog('TEXT', fullChannel, 'Link', response);
      }
  }

  // Handle leave command
  if (message.content.toLowerCase().startsWith('!leave')) {
    const connection = voiceConnections.get(message.guild.id);
    if (connection) {
      connection.destroy();
      voiceConnections.delete(message.guild.id);
      voiceReceivers.delete(message.guild.id);
      const response = '👋 Left voice channel!';
      message.reply(response);
      logDialog('TEXT', fullChannel, 'Link', response);
      console.log('Left voice channel');
    } else {
      const response = 'I am not currently in a voice channel.';
      message.reply(response);
      logDialog('TEXT', fullChannel, 'Link', response);
    }
  }

  // Handle status command
  if (message.content.toLowerCase() === '!status') {
    const connection = voiceConnections.get(message.guild.id);
    const botMember = message.guild.members.cache.get(client.user.id);
    const isDeafened = botMember?.voice?.deaf;
    const isMuted = botMember?.voice?.mute;

    let statusMessage = '**Link Status:**\n';
    statusMessage += `• Voice Channel: ${connection ? 'Connected' : 'Not connected'}\n`;
    statusMessage += `• Deafened: ${isDeafened ? 'Yes' : 'No'}\n`;
    statusMessage += `• Muted: ${isMuted ? 'Yes' : 'No'}\n`;

    if (isDeafened) {
      statusMessage += '\n💡 **Tip:** Right-click my name in the voice channel and select "Undeafen" to let me hear voice input!';
    }

    message.reply(statusMessage);
    logDialog('TEXT', fullChannel, 'Link', statusMessage.replace(/\n/g, ' '));
  }

  // Handle undeafen command
  if (message.content.toLowerCase() === '!undeafen') {
    if (!message.member.voice.channel) {
      const response = 'You need to be in a voice channel to use this command!';
      message.reply(response);
      logDialog('TEXT', fullChannel, 'Link', response);
      return;
    }

    const botMember = message.guild.members.cache.get(client.user.id);
    if (!botMember?.voice?.channel) {
      const response = 'I\'m not currently in a voice channel. Use `!join` first.';
      message.reply(response);
      logDialog('TEXT', fullChannel, 'Link', response);
      return;
    }

    try {
      // Check current deaf status
      const isCurrentlyDeafened = botMember.voice.deaf;

      if (!isCurrentlyDeafened) {
        const response = 'I\'m not deafened! I can already hear voice input.';
        message.reply(response);
        logDialog('TEXT', fullChannel, 'Link', response);
        return;
      }

      // Try to undeafen the bot using the correct method
      await botMember.voice.setDeaf(false);

      // Wait a moment and check if it worked
      await new Promise(resolve => setTimeout(resolve, 1000));

      const botMemberUpdated = message.guild.members.cache.get(client.user.id);
      const isStillDeafened = botMemberUpdated?.voice?.deaf;

      if (isStillDeafened) {
        const response = '❌ I couldn\'t undeafen myself automatically. Please right-click my name in the voice channel and select "Undeafen" manually.';
        message.reply(response);
        logDialog('TEXT', fullChannel, 'Link', response);
      } else {
        const response = '✅ Successfully undeafened! I can now hear voice input.';
        message.reply(response);
        logDialog('TEXT', fullChannel, 'Link', response);
      }
    } catch (error) {
      console.error('Failed to undeafen:', error);
      const response = '❌ I couldn\'t undeafen myself. Please right-click my name in the voice channel and select "Undeafen" manually. Error: ' + error.message;
      message.reply(response);
      logDialog('TEXT', fullChannel, 'Link', response);
    }
  }

  // Handle text conversations with Dialogflow CX
  if (message.content.toLowerCase().startsWith('!chat ')) {
    const text = message.content.slice(6); // Remove "!chat "
    console.log(`Processing chat message: ${text}`);
    
    try {
      const result = await detectIntent(text, message.author.id);
      const responseText = result.responseMessages?.[0]?.text?.text?.[0] || 'I am here, listening mindfully.';
      message.reply(responseText);
      logDialog('TEXT', fullChannel, 'Link', responseText);
      console.log(`Dialogflow response: ${responseText}`);
    } catch (error) {
      console.error('Error processing chat:', error);
      const errorResponse = 'I am experiencing a moment of digital meditation. Please try again.';
      message.reply(errorResponse);
      logDialog('TEXT', fullChannel, 'Link', errorResponse);
    }
  }

  // Handle general text questions (not commands) with enhanced analytics
  else if (!message.content.startsWith('!') && message.content.length > 3) {
    console.log(`Processing general message: ${message.content}`);
    
    try {
      // Analyze the message for advanced insights
      const sentiment = await analyzeTextSentiment(message.content);
      const emotionalContext = detectEmotionalCues(message.content);
      
      // Update user analytics
      updateUserAnalytics(message.author.id, {
        wordCount: message.content.split(' ').length,
        emotions: emotionalContext.emotions,
        sentiment: sentiment.score,
        messageType: 'text_chat',
        timestamp: new Date()
      });
      
      const result = await detectIntent(message.content, message.author.id);
      const responseText = result.responseMessages?.[0]?.text?.text?.[0];
      
      // Only respond if Dialogflow has a meaningful response
      if (responseText && responseText !== 'I am here, listening mindfully.' && responseText.length > 10) {
        message.reply(responseText);
        logDialog('TEXT', fullChannel, 'Link', responseText);
        console.log(`🎯 Dialogflow response (engagement: ${userContexts.get(message.author.id)?.engagementScore?.toFixed(1) || 'N/A'}): ${responseText}`);
        
        // Generate insights for highly engaged users
        const userContext = userContexts.get(message.author.id);
        if (userContext && userContext.engagementScore > 8) {
          const insights = generateConversationInsights(message.author.id);
          if (insights && insights.personalizedRecommendations.length > 0) {
            console.log(`💡 Insights for ${message.author.tag}:`, insights.personalizedRecommendations[0]);
          }
        }
      }
    } catch (error) {
      console.error('Error processing message:', error);
      // Don't respond to errors for general messages to avoid spam
    }
  }

  // Handle insights command - show user conversation insights
  if (message.content.toLowerCase() === '!insights') {
    try {
      const insights = generateConversationInsights(message.author.id);
      const analytics = userAnalytics.get(message.author.id);
      
      if (!insights || !analytics) {
        const response = 'I don\'t have enough conversation data yet. Chat with me more to generate insights!';
        message.reply(response);
        logDialog('TEXT', fullChannel, 'Link', response);
        return;
      }

      const insightsMessage = `
**Your Conversation Insights** 📊

**Engagement Level:** ${insights.engagementLevel.toFixed(1)}/10
**Emotional Trend:** ${insights.emotionalTrend}
**Total Interactions:** ${analytics.totalInteractions}
**Average Words per Message:** ${Math.round(analytics.totalWordCount / analytics.totalInteractions)}

**Your Top Topics:**
${Object.entries(analytics.topTopics || {})
  .sort(([,a], [,b]) => b - a)
  .slice(0, 3)
  .map(([topic, count]) => `• ${topic} (${count} times)`)
  .join('\n') || '• No specific topics tracked yet'}

**Personalized Recommendations:**
${insights.personalizedRecommendations.map(rec => `• ${rec}`).join('\n') || '• Keep exploring different topics!'}

**Most Active Time:** ${Object.entries(analytics.preferredTimeOfDay || {})
  .sort(([,a], [,b]) => b - a)[0]?.[0] || 'Not enough data'} sessions
      `;
      
      message.reply(insightsMessage);
      logDialog('TEXT', fullChannel, 'Link', insightsMessage.replace(/\n/g, ' '));
    } catch (error) {
      console.error('Error generating insights:', error);
      const errorResponse = 'Unable to generate insights at the moment. Please try again later.';
      message.reply(errorResponse);
      logDialog('TEXT', fullChannel, 'Link', errorResponse);
    }
  }

  // Handle preferences command - manage user preferences
  if (message.content.toLowerCase().startsWith('!preferences')) {
    const args = message.content.split(' ').slice(1);
    
    if (args.length === 0) {
      // Show current preferences
      const prefs = userPreferences.get(message.author.id) || {};
      const prefsMessage = `
**Your Current Preferences** ⚙️

**Response Style:** ${prefs.responseStyle || 'default'}
**Voice Enabled:** ${prefs.voiceEnabled !== false ? 'Yes' : 'No'}
**Language:** ${prefs.language || 'en-US'}

**Available Commands:**
\`!preferences style formal/casual/therapeutic\` - Set response style
\`!preferences voice on/off\` - Enable/disable voice responses
\`!preferences reset\` - Reset all preferences to default
      `;
      message.reply(prefsMessage);
      logDialog('TEXT', fullChannel, 'Link', prefsMessage.replace(/\n/g, ' '));
    } else if (args[0] === 'style' && args[1]) {
      const validStyles = ['formal', 'casual', 'therapeutic', 'default'];
      if (validStyles.includes(args[1])) {
        let prefs = userPreferences.get(message.author.id) || {};
        prefs.responseStyle = args[1];
        userPreferences.set(message.author.id, prefs);
        
        const response = `✅ Response style set to: ${args[1]}`;
        message.reply(response);
        logDialog('TEXT', fullChannel, 'Link', response);
      } else {
        const response = `❌ Invalid style. Choose from: ${validStyles.join(', ')}`;
        message.reply(response);
        logDialog('TEXT', fullChannel, 'Link', response);
      }
    } else if (args[0] === 'voice' && args[1]) {
      if (['on', 'off'].includes(args[1])) {
        let prefs = userPreferences.get(message.author.id) || {};
        prefs.voiceEnabled = args[1] === 'on';
        userPreferences.set(message.author.id, prefs);
        
        const response = `✅ Voice responses ${args[1] === 'on' ? 'enabled' : 'disabled'}`;
        message.reply(response);
        logDialog('TEXT', fullChannel, 'Link', response);
      } else {
        const response = '❌ Use "on" or "off" for voice preference';
        message.reply(response);
        logDialog('TEXT', fullChannel, 'Link', response);
      }
    } else if (args[0] === 'reset') {
      userPreferences.delete(message.author.id);
      const response = '✅ All preferences reset to default';
      message.reply(response);
      logDialog('TEXT', fullChannel, 'Link', response);
    }
  }

  // Handle stats command - show bot statistics
  if (message.content.toLowerCase() === '!stats') {
    try {
      const patterns = analyzeConversationPatterns();
      const totalContexts = userContexts.size;
      const activeUsersToday = patterns.activeUsers;
      
      const statsMessage = `
**Link Bot Statistics** 📈

**Overall Metrics:**
• Total Users: ${patterns.totalUsers}
• Active Users (24h): ${activeUsersToday}
• Average Engagement: ${patterns.averageEngagement.toFixed(2)}/10

**Popular Topics:**
${Object.entries(patterns.commonTopics)
  .sort(([,a], [,b]) => b - a)
  .slice(0, 5)
  .map(([topic, count]) => `• ${topic}: ${count} mentions`)
  .join('\n') || '• No topics tracked yet'}

**Server Status:**
• Voice Connections: ${voiceConnections.size}
• Memory Usage: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB
• Uptime: ${Math.round(process.uptime() / 3600)}h ${Math.round((process.uptime() % 3600) / 60)}m
      `;
      
      message.reply(statsMessage);
      logDialog('TEXT', fullChannel, 'Link', statsMessage.replace(/\n/g, ' '));
    } catch (error) {
      console.error('Error generating stats:', error);
      const errorResponse = 'Unable to generate statistics at the moment.';
      message.reply(errorResponse);
      logDialog('TEXT', fullChannel, 'Link', errorResponse);
    }
  }

  // Handle speak test command
  if (message.content.toLowerCase().startsWith('!speak')) {
    const connection = voiceConnections.get(message.guild.id);
    if (!connection) {
      message.reply('❌ I need to be in a voice channel first! Use `!join` to get me in there.');
      return;
    }

    // Check connection status
    if (connection.state.status !== VoiceConnectionStatus.Ready) {
      message.reply(`❌ Voice connection is not ready. Status: ${connection.state.status}`);
      return;
    }

    // Extract message to speak (default if none provided)
    const textToSpeak = message.content.substring(6).trim() ||
      'Hello! This is a voice test. I can hear you and respond with synthesized speech. The voice system is working properly!';

    try {
      console.log(`🔊 Testing TTS with: "${textToSpeak}"`);
      message.reply(`🔊 Generating TTS for: "${textToSpeak}"`);

      // Generate TTS audio with SSML enhancement
      const ssmlText = convertToSSML(textToSpeak);
      console.log(`🔊 SSML text: "${ssmlText}"`);

      const audioBuffer = await synthesizeSpeech(ssmlText, true);

      if (audioBuffer && audioBuffer.length > 0) {
        console.log(`🔊 TTS synthesis successful, audio size: ${audioBuffer.length} bytes`);

        // Create a readable stream from the audio buffer
        const { Readable } = require('stream');
        const audioStream = new Readable({
          read() {}
        });
        audioStream.push(audioBuffer);
        audioStream.push(null);

        const audioResource = createAudioResource(audioStream, {
          inputType: 'arbitrary',
          inlineVolume: true
        });

        // Set volume to 80% to avoid being too loud
        audioResource.volume.setVolume(0.8);
        const audioPlayer = createAudioPlayer();

        console.log(`🔊 Subscribing audio player to connection...`);
        connection.subscribe(audioPlayer);

        console.log(`🔊 Playing audio resource...`);
        audioPlayer.play(audioResource);

        audioPlayer.on(AudioPlayerStatus.Playing, () => {
          console.log(`🔊 Started playing TTS response`);
          message.reply('🔊 Playing voice test...');
        });

        audioPlayer.on(AudioPlayerStatus.Idle, () => {
          console.log(`✅ Finished playing test TTS`);
        });

        audioPlayer.on(AudioPlayerStatus.Buffering, () => {
          console.log(`🔊 Buffering TTS audio...`);
        });

        audioPlayer.on('error', (error) => {
          console.error('❌ Audio player error:', error);
          console.error('❌ Error code:', error.resource?.playbackDuration);
          console.error('❌ Error message:', error.message);
          message.reply(`❌ Voice test failed: ${error.message}`);
        });

        console.log(`🔊 Playing TTS response: "${textToSpeak}"`);
      } else {
        console.error('❌ TTS synthesis returned empty or invalid audio buffer');
        message.reply('❌ Failed to generate speech audio - TTS returned empty result');
      }
    } catch (error) {
      console.error('❌ Speech test error:', error);
      console.error('❌ Error stack:', error.stack);
      message.reply(`❌ Speech test failed: ${error.message}`);
    }
  }

  // Handle listen test command
  if (message.content.toLowerCase() === '!listen') {
    const connection = voiceConnections.get(message.guild.id);
    if (!connection) {
      message.reply('❌ I need to be in a voice channel first! Use `!join` to get me in there.');
      return;
    }

    const botMember = message.guild.members.cache.get(client.user.id);
    const isDeafened = botMember?.voice?.deaf;

    if (isDeafened) {
      message.reply('❌ I can\'t listen because I\'m deafened! Use `!undeafen` first or right-click my name in voice chat.');
      return;
    }

    message.reply('👂 **Voice listening test activated!**\nSpeak into your microphone now. I\'ll process any speech I hear and respond. Say something like:\n• "What is TPACK?"\n• "Tell me about AI in education"\n• "Hello Link"');
    console.log(`👂 Voice listening test activated by ${message.author.tag}`);
  }

  // Handle DialogflowCX test command
  if (message.content.toLowerCase().startsWith('!test')) {
    const testQuery = message.content.substring(5).trim() || 'what is TPACK';
    
    try {
      console.log(`🧪 Testing DialogflowCX with query: "${testQuery}"`);
      message.reply(`🧪 Testing DialogflowCX query: "${testQuery}"`);
      
      const result = await detectIntent(testQuery, message.author.id);
      
      if (result && result.response) {
        console.log(`✅ DialogflowCX test successful: ${result.response}`);
        message.reply(`✅ **DialogflowCX Response:** ${result.response}`);
      } else {
        console.log(`⚠️ DialogflowCX test returned no response`);
        message.reply(`⚠️ DialogflowCX test completed but returned no response`);
      }
    } catch (error) {
      console.error('❌ DialogflowCX test error:', error);
      message.reply(`❌ DialogflowCX test failed: ${error.message}`);
    }
  }

  // Handle help command
  if (message.content.toLowerCase() === '!help') {
    const helpMessage = `
**Link Commands:**
\`!join\` - Join your voice channel
\`!leave\` - Leave voice channel
\`!status\` - Check my current voice status
\`!undeafen\` - Try to undeafen myself (if deafened)
\`!chat <message>\` - Chat with me using AI
\`!insights\` - Show your conversation insights and analytics
\`!preferences\` - View/manage your personal preferences
\`!stats\` - Show bot usage statistics
\`!help\` - Show this help message

**Voice Testing Commands:**
\`!speak [message]\` - Test TTS voice output (uses sample text if no message)
\`!listen\` - Test voice input recognition (speak after using this)
\`!test [query]\` - Test DialogflowCX integration (default: "what is TPACK")

**Advanced Features:**
• **Context Memory**: I remember our conversations and adapt responses
• **Emotion Detection**: I understand emotional context in your messages
• **Personalized Responses**: Messages adapt to your communication style
• **Engagement Tracking**: I monitor conversation quality and suggest topics
• **User Preferences**: Customize response style, voice settings, and more

**General Chat:**
Just type any question or message, and I'll respond using AI! No special commands needed.

**Voice Features:**
• I can join voice channels and respond with TTS
• If I'm deafened, I can still send text/TTS but can't hear voice input
• Right-click my name → "Undeafen" to restore voice hearing
• Or use \`!undeafen\` command

*✨ New: I now provide intelligent, context-aware responses based on our conversation history and your emotional state!*
    `;
    message.reply(helpMessage);
    logDialog('TEXT', fullChannel, 'Link', helpMessage.replace(/\n/g, ' '));
  }
});

client.login(process.env.DISCORD_TOKEN).then(() => {
  console.log('Discord login successful');
}).catch((error) => {
  console.error('Failed to login to Discord:', error.message);
  console.error('Please check your DISCORD_TOKEN environment variable');
  process.exit(1);
});

// Voice state update handler
client.on('voiceStateUpdate', (oldState, newState) => {
  // Only care about our bot's state changes
  if (newState.member.id !== client.user.id) return;

  const oldDeaf = oldState.deaf;
  const newDeaf = newState.deaf;

  // If we got deafened
  if (!oldDeaf && newDeaf) {
    console.log('🔇 Bot was deafened');
    // Try to send a message to the text channel if we can find one
    if (newState.channel) {
      const textChannel = newState.guild.channels.cache
        .filter(ch => ch.type === 0) // TEXT channels
        .find(ch => ch.permissionsFor(client.user).has('SendMessages'));

      if (textChannel) {
        textChannel.send('🔇 I\'ve been deafened! I can still respond with text and TTS, but I can\'t hear voice input. Right-click my name and select "Undeafen" to restore voice hearing.');
      }
    }
  }

  // If we got undeafened
  if (oldDeaf && !newDeaf) {
    console.log('🔊 Bot was undeafened');
    if (newState.channel) {
      const textChannel = newState.guild.channels.cache
        .filter(ch => ch.type === 0) // TEXT channels
        .find(ch => ch.permissionsFor(client.user).has('SendMessages'));

      if (textChannel) {
        textChannel.send('🔊 I\'ve been undeafened! I can now hear voice input again.');
      }
    }
  }
});

// Keep the process alive
let shutdownRequested = false;

// Restore signal handlers with better handling
process.on('SIGINT', () => {
  if (!shutdownRequested) {
    console.log('Received SIGINT, shutting down gracefully...');
    shutdownRequested = true;
    client.destroy();
    // Don't exit immediately, let cleanup complete
    setTimeout(() => {
      process.exit(0);
    }, 1000);
  }
});

process.on('SIGTERM', () => {
  if (!shutdownRequested) {
    console.log('Received SIGTERM, shutting down gracefully...');
    shutdownRequested = true;
    client.destroy();
    // Don't exit immediately, let cleanup complete
    setTimeout(() => {
      process.exit(0);
    }, 1000);
  }
});