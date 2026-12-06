/** BGM の試聴ページ（bgm-preview.html）。本編を起動せずに、オープニング・エンディングの曲と町の3案を聴く（本編で流すのは案C）。 */
import { ENDING_THEME, OPENING_THEME, SONGS, TOWN_THEME, type Song } from './song';
import { BgmPlayer } from './synth';

const list = document.getElementById('songs')!;
const players: BgmPlayer[] = [];

function card(song: Song, player: BgmPlayer): () => void {
  const root = list.appendChild(document.createElement('section'));
  root.className = 'song';
  const loopBars = song.bars - (song.loopFromBar ?? 0);
  const seconds = Math.round(loopBars * song.stepsPerBar * 30 / song.bpm);
  const meter = song.stepsPerBar === 6 ? '3拍子' : '4拍子';
  const inGame = song === TOWN_THEME ? '（本編で使用中）' : '';
  const name = song === OPENING_THEME ? 'オープニング' : song === ENDING_THEME ? 'エンディング' : `案${song.id.toUpperCase()}`;
  const intro = song.loopFromBar ? `前奏 ${song.loopFromBar} 小節の後、` : '';
  root.innerHTML = `<h2>${name}「${song.title}」${inGame}</h2>
    <p>${song.mood}／テンポ ${song.bpm}・${meter}・${intro}${loopBars} 小節（約 ${seconds} 秒）でくり返し</p>
    <div class="row"><button type="button">さいせい</button><div class="bars"></div></div>`;
  const button = root.querySelector('button')!;
  const bars = Array.from({ length: song.bars }, () => root.querySelector('.bars')!.appendChild(document.createElement('span')));
  button.addEventListener('click', () => {
    const playing = player.isPlaying;
    for (const other of players) other.stop();
    if (!playing) player.play();
  });
  return () => {
    root.classList.toggle('playing', player.isPlaying);
    button.textContent = player.isPlaying ? 'ていし' : 'さいせい';
    bars.forEach((bar, i) => bar.classList.toggle('on', player.isPlaying && i === player.bar));
  };
}

const updates = [OPENING_THEME, ENDING_THEME, ...SONGS].map(song => {
  const player = new BgmPlayer(song);
  players.push(player);
  return card(song, player);
});

// The scheduler runs slightly ahead of what is audible, so the highlight leads by up to ~0.1 s.
function tick() {
  for (const update of updates) update();
  requestAnimationFrame(tick);
}
tick();
