const { Client, GatewayIntentBits } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus, VoiceConnectionStatus, entersState } = require('@discordjs/voice');

// Create a test client to verify voice functionality
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates
  ]
});

client.once('ready', () => {
  console.log('✅ Voice test bot ready!');
  console.log('Available commands:');
  console.log('- !testjoin - Join your voice channel');
  console.log('- !testspeak - Test TTS output');
  console.log('- !testlisten - Start listening for voice input');
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  if (message.content === '!testjoin') {
    const channel = message.member?.voice.channel;
    if (!channel) {
      return message.reply('❌ You need to be in a voice channel first!');
    }

    try {
      const connection = joinVoiceChannel({
        channelId: channel.id,
        guildId: channel.guild.id,
        adapterCreator: channel.guild.voiceAdapterCreator,
      });

      await entersState(connection, VoiceConnectionStatus.Ready, 30_000);
      message.reply('✅ Successfully joined voice channel! Use `!testspeak` to test voice output.');
    } catch (error) {
      console.error('❌ Voice connection error:', error);
      message.reply('❌ Failed to join voice channel: ' + error.message);
    }
  }

  if (message.content === '!testspeak') {
    message.reply('🔊 Testing voice output...');
    // This would trigger TTS in the main bot
  }

  if (message.content === '!testlisten') {
    message.reply('👂 Testing voice input...');
    // This would start listening in the main bot
  }
});

// Only run if this file is executed directly (for testing)
if (require.main === module) {
  client.login(process.env.DISCORD_TOKEN);
}

module.exports = { testVoiceConnection: true };