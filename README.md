# Link - AI Voice Discord Bot 🤖🎤

[![Deploy Status](https://img.shields.io/badge/deploy-active-brightgreen)](https://monkbot-cx-764622313474.us-central1.run.app)
[![Security](https://img.shields.io/badge/security-monitored-blue)](https://github.com/advisories)
[![Node.js](https://img.shields.io/badge/node-18%2B-brightgreen)](https://nodejs.org)
[![Discord.js](https://img.shields.io/badge/discord.js-14.13.0-blue)](https://discord.js.org)

An advanced AI-powered Discord bot featuring bi-directional voice conversations, intelligent responses via Dialogflow CX, and mindfulness-focused interactions. Link joins voice channels, listens to users, and responds with both text and speech using Google Cloud AI services.

## � Key Features

### 🎙️ Voice Intelligence
- **Real-time Voice Chat**: Speaks and listens in Discord voice channels
- **Automatic Greeting**: Welcomes users when joining voice channels  
- **Smart Audio Processing**: Handles multiple audio encodings for optimal compatibility
- **Volume Optimization**: Comfortable audio levels with inline volume control

### 🧠 AI-Powered Conversations
- **Dialogflow CX Integration**: Context-aware, intelligent responses
- **Mindfulness Focus**: Specialized in meditation, wisdom, and wellbeing guidance
- **Fallback Intelligence**: Smart responses even when cloud services are unavailable
- **Multi-format Interaction**: Seamless text and voice communication

### 🔧 Technical Excellence
- **Google Cloud Stack**: Speech-to-Text, Text-to-Speech, Dialogflow CX
- **Robust Error Handling**: Graceful failure recovery and reconnection
- **Security First**: Regular vulnerability monitoring and updates
- **Production Ready**: Deployed on Google Cloud Run with health monitoring

## � Quick Start

### Prerequisites
- Node.js 18+
- Discord Bot Token
- Google Cloud Project with enabled APIs:
  - Speech-to-Text API
  - Text-to-Speech API  
  - Dialogflow CX API

### Installation

1. **Clone and Install**
   ```bash
   git clone [repository-url]
   cd Monkbot\ GC
   npm install
   ```

2. **Configure Environment**
   ```bash
   # Create .env file
   DISCORD_TOKEN=your_discord_bot_token
   GOOGLE_APPLICATION_CREDENTIALS=./service-account-key.json
   DIALOGFLOW_PROJECT_ID=your-gcp-project-id
   DIALOGFLOW_AGENT_ID=your-dialogflow-agent-id
   DIALOGFLOW_LOCATION=us-central1
   ```

3. **Add Service Account Key**
   - Download your GCP service account key as `service-account-key.json`
   - Place in project root directory

4. **Set up Configuration Files**
   ```bash
   # Copy example files and update with your values
   cp .env.production.example .env.production
   cp service-account-key.json.example service-account-key.json
   cp deploy-east.sh.example deploy-east.sh  # or .ps1 for Windows
   
   # Edit each file with your actual credentials
   ```

5. **Run the Bot**
   ```bash
   npm start
   ```

### 🔐 Security Setup

**Important**: Never commit sensitive files to version control!

The following files contain secrets and are gitignored:
- `.env.production` - Contains Discord token and environment variables
- `service-account-key.json` - Google Cloud service account credentials  
- `deploy-east.sh` / `deploy-east.ps1` - Deployment scripts with tokens
- `cloudbuild.yaml` - Cloud Build configuration with substitution variables

Use the provided `.example` files as templates and replace with your actual values.

## 🎮 Discord Commands

### Voice Commands
- `!join` - Join your current voice channel
- `!leave` - Leave the voice channel  
- `!status` - Check bot's voice status
- `!undeafen` - Try to undeafen the bot

### Chat Commands
- `!chat <message>` - Chat with AI using Dialogflow CX
- `!insights` - View your personal conversation analytics and patterns
- `!preferences` - Manage your response style, voice settings, and preferences  
- `!stats` - View bot usage statistics and community insights
- `!help` - Show all available commands
- Just type normally - Link responds with context-aware conversation

### Advanced Features  
- **Context Memory**: Remembers up to 25 interactions per user with conversation continuity
- **Emotion Detection**: Analyzes sentiment and emotional state for adaptive responses
- **Personalized Responses**: Adapts tone and style based on your preferences and engagement
- **User Analytics**: Tracks conversation patterns, topics, and provides personalized insights
- **Smart Preferences**: Customize response style (formal/casual/therapeutic) and voice settings

### Voice Interaction
- Simply speak when Link is in your voice channel
- Link will transcribe your speech and respond with both text and voice
- No special commands needed for voice chat

## 🏗️ Architecture

### Core Components
```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Discord Bot   │    │  Google Cloud    │    │   Dialogflow    │
│   (Discord.js)  │◄──►│  Speech Services │◄──►│      CX         │
└─────────────────┘    └──────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│  Voice Channel  │    │   Audio Processing│    │   AI Responses  │
│   Management    │    │  (STT/TTS/Audio)  │    │  (Context-Aware)│
└─────────────────┘    └──────────────────┘    └─────────────────┘
```

### Technology Stack
- **Runtime**: Node.js 18+ with Express.js
- **Discord**: Discord.js v14 with @discordjs/voice
- **Google Cloud**: Speech-to-Text, Text-to-Speech, Dialogflow CX
- **Deployment**: Google Cloud Run with Docker
- **Audio**: FFmpeg for audio processing

## 🛠️ Commands

- `!join` - Join your voice channel
- `!leave` - Leave voice channel
- `!chat <message>` - Chat with AI
- `!help` - Show help message

## 📊 Monitoring

- **Health Check**: `GET /health`
- **Status**: `GET /status`
- **Logs**: Check `dialog_log.txt` for conversations

## 🚀 Deployment to GCP

### Using Cloud Run

1. **Build and push to GCR:**
   ```bash
   gcloud builds submit --tag gcr.io/YOUR_PROJECT/link-bot .
   ```

2. **Deploy to Cloud Run:**
   ```bash
   gcloud run deploy link-bot \
     --image gcr.io/YOUR_PROJECT/link-bot \
     --platform managed \
     --region us-central1 \
     --allow-unauthenticated \
     --set-env-vars DISCORD_TOKEN=YOUR_TOKEN \
     --set-env-vars GOOGLE_APPLICATION_CREDENTIALS=/app/service-account-key.json
   ```

## 🔧 Troubleshooting

### Common Issues

1. **Bot doesn't join voice channel:**
   - Check bot permissions in Discord server
   - Ensure user is in voice channel when typing `!join`

2. **Logging not working:**
   - Check file permissions for `dialog_log.txt`
   - Ensure bot has write access to working directory

3. **Voice transcription issues:**
   - Verify Google Cloud Speech-to-Text API is enabled
   - Check service account permissions

### Debug Commands

```bash
# Test GCP services
node test-gcp.js

# Check server status
curl http://localhost:8080/status

# View conversation logs
tail -f dialog_log.txt
```