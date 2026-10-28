# Bundled FIGlet fonts

Source for every font: `https://raw.githubusercontent.com/cmatsuoka/figlet/master/fonts/<name>.flf`
(the FIGlet 2.2.5 distribution), downloaded 2026-10-28, stored unmodified. FIGlet itself is
distributed under the BSD 3-Clause licence; these fonts ship with it and carry the notices
quoted below (taken verbatim from each font's header comment). None carries a restrictive notice.

| Font | Author / comment excerpt | Licence status |
|---|---|---|
| standard | "Standard by Glenn Chappell & Ian Chai 3/93 -- based on Frank's .sig" … "Permission is hereby given to modify this font, as long as the modifier's name is placed on a comment line." | Freely redistributable/modifiable with attribution of modifiers |
| slant | "Slant by Glenn Chappell 3/93 -- based on Standard" … "Permission is hereby given to modify this font, as long as the modifier's name is placed on a comment line." | Same |
| small | "Small by Glenn Chappell 4/93 -- based on Standard" … "Permission is hereby given to modify this font, as long as the modifier's name is placed on a comment line." | Same |
| big | "Big by Glenn Chappell 4/93 -- based on Standard" … "Permission is hereby given to modify this font, as long as the modifier's name is placed on a comment line." | Same |
| banner | "banner.flf version 2 by Ryan Youck (youck@cs.uregina.ca) (From a unix program called banner)" … "I am not responsible for use of this font" | No restriction stated; FIGlet-distributed |
| block | "Block by Glenn Chappell 4/93 -- straight version of Lean" … "Permission is hereby given to modify this font, as long as the modifier's name is placed on a comment line." | Same as standard |
| shadow | "Shadow by Glenn Chappell 6/93 -- based on Standard & SmShadow" … "Permission is hereby given to modify this font, as long as the modifier's name is placed on a comment line." | Same as standard |
| script | "Script by Glenn Chappell 4/93" … "Permission is hereby given to modify this font, as long as the modifier's name is placed on a comment line." | Same as standard |
| mini | "Mini by Glenn Chappell 4/93" … "Permission is hereby given to modify this font, as long as the modifier's name is placed on a comment line." | Same as standard |
| digital | "Digital by Glenn Chappell 1/94 -- based on Bubble" … "Permission is hereby given to modify this font, as long as the modifier's name is placed on a comment line." | Same as standard |

Note: `digital.flf` is Latin-1 encoded (not UTF-8) and uses DEL (0x7F) as its hardblank;
`scripts/gen-fonts.ts` reads all fonts as latin1 so they round-trip byte-exact.
