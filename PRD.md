Here’s a detailed **Product Requirements Document (PRD)** for deploying a **Google Dialogflow CX (DialogDX) voice chatbot agent** into **Discord voice channels**, designed to facilitate engaging conversations around **technology, AI, and TPACK-based learning**.

---

# 🧘 MonkBot CX PRD: Google Dialogflow CX Voice Agent for Discord

## 📌 Overview

This project integrates **Google Dialogflow CX** with **Discord voice channels** to create a conversational agent that teaches and discusses **technology, AI, and pedagogical frameworks**—specifically **TPACK (Technological Pedagogical Content Knowledge)**. The bot will use **voice input/output**, support **natural dialogue**, and be hosted via **Google Cloud Run** for scalability.

---

## 🎯 Goals

- Enable real-time voice conversations in Discord using Dialogflow CX
- Teach and discuss tech, AI, and learning methods using TPACK
- Support both text and voice interactions
- Deploy using Google Cloud Platform (GCP) with minimal cost
- Ensure modularity for future expansion (e.g., web, mobile)

---

## 🧱 Architecture

| Layer              | Component                      | Tech Stack / Version                  |
|--------------------|--------------------------------|---------------------------------------|
| **NLP Engine**      | Dialogflow CX                  | Dialogflow CX (2025 consolidated console) |
| **Voice I/O**       | Discord Voice + SSML           | Discord.js `v14.13.0` or discord.py `v2.3.2` |
| **Hosting**         | Cloud Run                      | GCP Cloud Run (fully managed)         |
| **Bot Logic**       | Node.js or Python              | Node.js `v18+` or Python `3.10+`      |
| **Prompt Design**   | TPACK-aligned flows            | Dialogflow CX flows + intents         |
| **Voice Output**    | SSML-enhanced responses        | Google TTS via Dialogflow fulfillment |
| **Voice Input**     | Discord voice capture (custom) | External STT or Discord audio stream  |

---

## 🧩 Features

### 🎙️ Voice Interaction
- Discord bot joins voice channels
- Captures user speech (via Discord audio stream or push-to-talk)
- Sends audio/text to Dialogflow CX for intent detection
- Responds with SSML-enhanced TTS output

### 🧠 TPACK Learning Framework
- Dialogflow CX flows designed around:
  - **Technology Knowledge**: AI tools, programming, automation
  - **Pedagogical Knowledge**: Inquiry-based learning, scaffolding
  - **Content Knowledge**: CS fundamentals, ML concepts
- Agent adapts tone and depth based on user queries

### 📚 Conversational Design
- Uses **NoMatch** and **NoInput** events to gracefully handle silence or confusion
- Escalates to live agent or fallback flow after 3 failed attempts
- Uses **SSML** for natural speech synthesis (pauses, emphasis, tone)

---

## 🛠️ Setup & Deployment

### 🔧 Prerequisites
- Google Cloud account with Dialogflow CX enabled
- Discord developer account with bot token
- GCP service account with access to Dialogflow and Cloud Run

### 🐳 Deployment Steps

1. Clone the [Dialogflow CX Discord integration repo](https://github.com/GoogleCloudPlatform/dialogflow-integrations/tree/master/cx/discord)
2. Add your GCP service account key to the project folder
3. Configure `server.js` or `bot.py` with:
   - Discord token
   - Dialogflow CX agent ID
   - Fulfillment endpoint
4. Build and deploy to Cloud Run:
   ```bash
   gcloud builds submit --tag gcr.io/PROJECT-ID/dialogflow-discord
   gcloud beta run deploy --image gcr.io/PROJECT-ID/dialogflow-discord \
     --service-account DIALOGFLOW_SERVICE_ACCOUNT \
     --memory 1Gi
   ```

---

## 📁 Repo Structure

```
monkbot-cx/
├── server.js or bot.py
├── Dockerfile
├── .env (Discord token, GCP keys)
├── flows/
│   ├── tpack_intro.flow.json
│   ├── ai_ethics.flow.json
├── intents/
│   ├── teach_ml.intent.json
│   ├── scaffold_learning.intent.json
```

---

## 📊 Success Metrics

| Metric                        | Target Value |
|------------------------------|--------------|
| Voice latency (input → reply)| < 2 seconds  |
| Intent match accuracy        | > 90%        |
| TPACK concept coverage       | 100% mapped  |
| Bot uptime                   | > 99%        |
| Setup time for contributors  | < 15 minutes |

---

## 💸 Cost Estimate

| Component         | Monthly Cost (9k requests) |
|------------------|----------------------------|
| Dialogflow CX     | ~$18 (text) / ~$58 (voice) |
| Cloud Run hosting | ~$5–$30 (light usage)      |
| Discord hosting   | Free                       |

> Covered by GCP’s $600 free trial for new users

---

Would you like me to generate sample TPACK-aligned Dialogflow flows or help scaffold the Discord bot logic next? I can also help you design the SSML-enhanced voice responses to sound more monk-like.
