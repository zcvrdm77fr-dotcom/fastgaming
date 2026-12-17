// Short, original Web Audio sounds. Select from visible state only, never the hidden deck.
const cardSounds = new Map([
  ['upi.webp','run'],['pantti','cans'],['miro','bruh'],['laptop','crash'],['found','coins'],
  ['charger','battery'],['krouvi','huh'],['loan','drop'],['repaid','coins'],['robbed','bruh'],
  ['pizza','gull'],['lokki.webp','gull'],['hirvi','horn'],['dj','scratch'],
  ['kkona-dippi','splat'],['kkona-juhlat','banjo'],['kkona-vaahto','bubbles'],
  ['kkona-kuitti','cans'],['kkona-live','laugh'],['kkona-laiva','ship']
]);
const kauppisSounds = ['huh','wah','pop','drop','bruh','splat','gull','bubbles','boing','pop','coins','banjo','laugh','sold','coinari','coinari'];
export function cardSound(card) {
  if (card.image === 'vankila' || card.jail) return 'jail';
  if (/^kauppis-\d+$/.test(card.image)) return kauppisSounds[Number(card.image.slice(8))] ?? 'huh';
  return cardSounds.get(card.image) ?? (card.cash > 0 ? 'banjo' : card.cash < 0 ? 'wah' : 'boing');
}

export function gameSounds(before, after, localId) {
  if (!before) return [];
  const cues = [];
  if (after.chatId !== before.chatId && after.chat.at(-1)?.playerId !== localId) cues.push('chat');
  if (after.revision === before.revision) return cues;
  if (after.status === 'finished') return ['win'];
  if (after.status === 'lobby') return [after.players.length < before.players.length ? 'drop' : 'pop'];
  if (before.status === 'lobby') return ['banjo'];
  const roll = after.lastRoll?.id !== before.lastRoll?.id;
  const old = before.players.find(p => p.id === before.turn);
  const player = after.players.find(p => p.id === before.turn);
  if (roll) cues.push('dice');
  if (after.card && (roll || before.turn !== after.turn || before.card?.title !== after.card.title)) {
    cues.push(cardSound(after.card));
  } else if (after.auction) {
    cues.push(!before.auction ? 'hammer' : after.auction.bid > before.auction.bid ? 'bid' : 'drop');
  } else if (before.auction) {
    cues.push(after.assets[before.auction.tile] ? 'sold' : 'wah');
  } else if (player?.bankrupt && !old?.bankrupt) cues.push('bruh');
  else if (player?.jail != null && old?.jail == null) cues.push('jail');
  else if (after.debt && !before.debt) cues.push('bruh');
  else if (before.offer !== null && !after.offer) cues.push('hammer');
  else if (after.offer && !before.offer) cues.push('huh');
  else if (before.phase === 'purchase' && after.assets[before.purchase]) cues.push('sold');
  else if (player?.cash > old?.cash) cues.push('coins');
  else if (player?.cash < old?.cash) cues.push('wah');
  else if (roll && after.dice[0] === after.dice[1]) cues.push('boing');
  else if (before.turn !== after.turn) cues.push(after.turn === localId ? 'turn' : 'pop');
  else cues.push('pop');
  return cues;
}

export function makeSounds(enabled) {
  let context, output, noise;
  function unlock() {
    if (!enabled) return;
    try {
      if (!context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        context = new Audio();
        output = context.createGain();
        output.gain.value = .29;
        output.connect(context.destination);
        noise = context.createBuffer(1,Math.floor(context.sampleRate * .5),context.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i=0;i<samples.length;i++) samples[i] = Math.random()*2 - 1;
      }
      if (context.state !== 'running') context.resume().catch(()=>{});
    } catch { /* Audio is optional on devices without Web Audio. */ }
  }
  function toggle() {
    enabled = !enabled;
    if (enabled) unlock();
    if (output) output.gain.setTargetAtTime(enabled ? .29 : 0, context.currentTime, .008);
    if (enabled) play('banjo');
    return enabled;
  }
  function play(effect, delay=0, fast=false) {
    if (!enabled || !output || document.hidden) return;
    const start = context.currentTime + delay;
    const speed = fast ? .48 : 1;
    // A pitch slide with optional resonant filtering, used for both plucks and vowel sounds.
    function note(when, from, to, length, volume=.3, wave='sine', formant=0) {
      const t = start + speed * when, end = t + speed * length;
      const gain = context.createGain();
      const src = wave === 'noise' ? context.createBufferSource() : context.createOscillator();
      if (wave === 'noise') src.buffer = noise;
      else {
        src.type = wave;
        src.frequency.setValueAtTime(from,t);
        src.frequency.exponentialRampToValueAtTime(to,end);
      }
      if (formant) {
        const band = context.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.setValueAtTime(formant,t);
        band.Q.value = 3;
        src.connect(band);
        band.connect(gain);
      } else src.connect(gain);
      gain.gain.setValueAtTime(0,t);
      gain.gain.linearRampToValueAtTime(volume * (fast ? .6 : 1),t+.004);
      gain.gain.exponentialRampToValueAtTime(.0001,end);
      gain.connect(output);
      src.start(t);
      src.stop(end+.004);
    }
    const pluck = (t,hz) => {
      note(t,hz*1.04,hz,.29,.29,'triangle');
      note(t,hz*2.013,hz*2,.12,.12);
      note(t,0,0,.045,.16,'noise',1750);
    };
    const riff = (...notes) => notes.forEach((hz,i)=>pluck(i*.082,hz));
    const vowel = (t,hz,end,d,a,b) => {
      note(t,hz,end,d,.3,'triangle');
      for (const f of [a,b]) note(t,hz,end,d,.48,'sawtooth',f);
    };
    const knock = (t,pitch=380) => {
      note(t,pitch,94,.11,.44,'triangle');
      note(t,0,0,.052,.44,'noise',1800);
    };
    const honk = (t,hz) => {
      note(t,hz,hz*.84,.44,.28,'sawtooth',hz*2.5);
      note(t,hz*1.5,hz*1.29,.43,.24,'triangle');
    };
    switch(effect) {
      case 'dice': [0,.063,.17,.285,.37,.45,.52,.57].forEach((t,i)=>knock(t,440+i%3*135)); break;
      case 'chat': note(0,510,790,.16,.17); break;
      case 'turn': riff(392,587); break;
      case 'bid': pluck(0,660); break;
      case 'hammer': knock(0);knock(.13);break;
      case 'sold': knock(0);pluck(.1,587);pluck(.17,880);break;
      case 'coins': riff(784,1175,1568);break;
      case 'cans': [0,.09,.16].forEach((t,i)=>{
        note(t,0,0,.17,.5,'noise',3000);
        note(t,1230+i*237,1200+i*237,.18,.16);
      });pluck(.27,987);break;
      case 'run': riff(262,330,392,523,659);note(.26,500,1650,.29,.14);break;
      case 'win': riff(294,370,440,587,740,880,1175);break;
      case 'banjo': riff(294,370,440,494,587);break;
      case 'laugh': [0,.115,.23].forEach((t,i)=>vowel(t,292-i*34,155,.22,720,1350));break;
      case 'bruh': knock(0,120);vowel(.025,146,59,.63,570,1120);break;
      case 'huh': vowel(0,150,445,.42,620,1310);break;
      case 'splat':
        note(0,535,92,.18,.27,'triangle');
        note(.1,0,0,.26,.45,'noise',780);
        note(.11,105,47,.34,.48);
        note(.19,315,750,.105,.17);
        break;
      case 'bubbles':
        note(0,0,0,.46,.24,'noise',1600);
        [268,442,338,586,705,452,875].forEach((hz,i) => note(i*.065,hz,hz*1.82,.095,.2));
        note(.48,540,95,.24,.31,'triangle');
        break;
      case 'horn': honk(0,369);honk(.18,288);break;
      case 'ship': honk(0,122);honk(.04,154);break;
      case 'wah': vowel(0,247,182,.34,520,960);vowel(.19,185,92,.42,475,870);break;
      case 'battery': note(0,660,660,.19);note(.135,440,70,.46,.25,'triangle');break;
      case 'crash': [0,.11,.19,.25].forEach((t,i)=>{knock(t,300-i*55);note(t,0,0,.16,.47,'noise',2400);});break;
      case 'gull': [0,.17].forEach(t=>vowel(t,866,425,.22,890,1640));break;
      case 'scratch': [0,.095,.21].forEach(t=>{note(t,130,705,.13,.2,'sawtooth',1024);note(t+.045,680,80,.11,.21);});break;
      case 'coinari':
        [392,494,587,784,988,1175,1568].forEach((hz,i) => pluck(i*.072,hz));
        [784,988,1175].forEach(hz => note(.57,hz,hz,.48,.18,'triangle'));
        break;
      case 'jail':
        note(0,0,0,.24,.25,'noise',1800);
        knock(.24);knock(.33,130);
        [510,645,750].forEach(hz=>note(.25,hz,hz,.41,.13,'triangle'));
        break;
      case 'boing': note(0,130,765,.22,.38,'triangle');note(.11,735,185,.38,.28);break;
      case 'drop': note(0,422,132,.17,.22);break;
      default: note(0,282,580,.13,.25);
    }
  }
  return {unlock,toggle,play,enabled:()=>enabled};
}
