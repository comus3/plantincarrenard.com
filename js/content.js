// Everything the site says. Edit here; the screens lay it out.

export const ME = {
  name: 'Côme Plantin-Carrenard',
  line: "i'm the back end guy",
  where: 'Belgium',
  email: 'come.plantin.carrenard@gmail.com',
  links: [
    { label: 'GitHub', text: 'github.com/comus3', url: 'https://github.com/comus3' },
    { label: 'Twitch', text: 'twitch.tv/comus3', url: 'https://twitch.tv/comus3' },
    { label: 'Mail', text: 'come.plantin.carrenard@gmail.com', url: 'mailto:come.plantin.carrenard@gmail.com' },
  ],
  about: [
    'Industrial engineer by training, programmer by habit. I studied at ECAM in Brussels, first industrial engineering, then computer science.',
    'I like the back of things: C, Linux, small tools that do one job, and machines that are a bit too old. Neural networks too. I once wrote my own AI framework in C to see how it works underneath.',
    'When something on my desk annoys me twice, it usually ends up as a program.',
  ],
  skills: ['C', 'C#', 'Python', 'Rust', 'JavaScript / Node.js', 'SQL', 'Linux'],
  languages: [['French', 'native'], ['English', 'C1+'], ['German', 'A2']],
  education: [
    ['2021-2024', 'ECAM, Brussels', 'Bachelor in Industrial Engineering'],
    ['2024-', 'ECAM, Brussels', "Master's in Computer Science"],
    ['2012-2018', 'Christ Roi, Ottignies', 'High school diploma'],
  ],
};

// Public repositories, with the descriptions they carry on GitHub.
export const PROJECTS = [
  { name: 'tapebox', lang: 'C', year: 2026, url: 'https://comus3.github.io/tapebox/',
    text: 'Meeting recorder and transcriber for Linux. Records calls through PipeWire, transcribes them locally with whisper.cpp, labels the speakers, and gives you one offline HTML page to share.' },
  { name: 'presencelock', lang: 'C', year: 2026, url: 'https://github.com/comus3/presencelock',
    text: 'Locks your session when nobody is at the desk. The webcam looks for a face only when you stop typing.' },
  { name: 'cutroom', lang: 'C', year: 2026, url: 'https://github.com/comus3/cutroom',
    text: 'A video-making toolbox for the terminal: a text UI over small tools for cutting film to music, preparing footage, and breaking pictures the way real codecs break them.' },
  { name: 'notifytools', lang: 'C', year: 2026, url: 'https://github.com/comus3/notifytools',
    text: 'Desktop-notification helpers: Claude Code hooks, Bluetooth connect and disconnect, notifications held while you are on another session.' },
  { name: 'hyprtools', lang: 'C', year: 2026, url: 'https://github.com/comus3/hyprtools',
    text: 'Small Hyprland helpers: an event stream for scripts, per-monitor workspace buttons for waybar, the bar over fullscreen windows on hover.' },
  { name: 'spotify-mcp', lang: 'TypeScript', year: 2026, url: 'https://github.com/comus3/spotify-mcp',
    text: 'Self-hosted MCP server exposing the Spotify Web API as tools (OAuth PKCE, streamable HTTP).' },
  { name: 'eurobots_software', lang: 'C++', year: 2025, url: 'https://github.com/comus3/eurobots_software',
    text: 'Software of the DAFT bot team for the 2025 Eurobot competition.' },
  { name: 'conways_game_of_life_gpu', lang: 'Rust', year: 2024, url: 'https://github.com/comus3/conways_game_of_life_gpu',
    text: "Conway's game of life on the GPU." },
  { name: 'cloth_sim', lang: 'Rust', year: 2024, url: 'https://github.com/comus3/cloth_sim',
    text: 'Cloth simulation.' },
  { name: 'Time_based_DB', lang: 'Python', year: 2024, url: 'https://github.com/comus3/Time_based_DB',
    text: 'A time-based database written from scratch, with retention and interpolated values so the data plots nicely.' },
  { name: 'FFT-Filter', lang: 'Python', year: 2023, url: 'https://github.com/comus3/FFT-Filter',
    text: 'Signal filtering with the FFT, on top of libraries I wrote for it.' },
];

// The forum of the old site, kept as it was.
export const FORUM = [
  ['ChibreLaser', '2025-01-10 14:22', 'ptdrr ton site il est stylé mais on dirait un virus qui demande mon RIB, j’adore !'],
  ['ClownDuWeb', '2025-01-10 14:20', 'Wsh ton truc là, ça sent le geek en pyjama qui mange des chips devant Sublime Text.'],
  ['ROOT', '2025-01-10 14:19', 'Hola aventurier! Appuies sur t pour une super surprise.'],
  ['JeanFluo', '2025-01-10 14:19', 'Mec y’a plus de vert ici que dans un champ de canabis, ralentis un peu bg.'],
  ['RoiDuDramatique', '2025-01-10 14:16', '“Fake forum” mais c’est quoi la prochaine étape ? Tu nous crées un MySpace en 2025 ?'],
  ['BZH_en_force', '2025-01-10 14:14', 'ton site c’est bien mais ça manque de crêpes et d’alcool, 5/10'],
  ['KheyPasNet', '2025-01-10 14:13', 'mdr ton site il lag même quand je scrolle, un truc digne de Windows 95'],
  ['BricoTroll', '2025-01-10 14:12', '“Hardworking individual” mais gros c’est toi qui fais les trucs en dernière minute avoue.'],
  ['FlexDuHTML', '2025-01-10 14:10', 'j’ai lu “neural networks” mais on sait tous que t’as mis ça pour flex. T’as cliqué un tuto et c’est tout.'],
  ['DaronRespecte', '2025-01-10 14:09', 'Ton site c’est bien mais si j’le montre à ma daronne elle va croire que j’suis devenu hacker.'],
  ['JusDeClavier', '2025-01-10 14:08', 'Stylé ton site mais wsh pourquoi mon ventilo il fait le bruit d’un avion qui décolle ?'],
  ['JpeuxPasJaiWeb', '2025-01-10 14:07', 'On est d’accord que t’as mis “Linux” juste pour impressionner un recruteur hein ? Allez avoue gros.'],
];
