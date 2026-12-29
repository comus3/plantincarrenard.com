// Everything the site says. Edit here; the screens lay it out.

export const ME = {
  name: 'Côme Plantin-Carrenard',
  line: "i'm the back end guy",
  where: 'Belgium',
  email: 'come@plantincarrenard.com',
  links: [
    { label: 'GitHub', text: 'github.com/comus3', url: 'https://github.com/comus3' },
    { label: 'Mail', text: 'come@plantincarrenard.com', url: 'mailto:come@plantincarrenard.com' },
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
// What is left of the made-up board of the first version of the site. The real messages come from the server.
export const FORUM = [
  ['ROOT', '2025-01-10 14:19', 'Hola aventurier! Appuies sur t pour une super surprise.'],
  ['DaronRespecte', '2025-01-10 14:09', 'Ton site c’est bien mais si j’le montre à ma daronne elle va croire que j’suis devenu hacker.'],
  ['JusDeClavier', '2025-01-10 14:08', 'Stylé ton site mais wsh pourquoi mon ventilo il fait le bruit d’un avion qui décolle ?'],
];
