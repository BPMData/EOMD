# Tap Marks

Play a song and tap keys at the moments that matter. Each key gets its own row, so Space can mean "snowflake splash"
and K can mean "the big shake". The marks save as a small `.json` file that a music video (or Claude) can read.

## Open it
- **On this computer:** double-click `tapmarks/tapmarks.html`. It works with no internet; nothing leaves the computer.
- **As an app:** open https://bpmdata.github.io/EOMD/tapmarks/tapmarks.html in Chrome or Edge and press the install
  button in the address bar. It then opens from the Start menu or Dock and works offline.

## Use it
1. Drop an MP3 or WAV on the page (or press **Open song**).
2. Press **Enter** to play. Tap any letter, number or **Space** at the moments you want. Hold a key to mark a long
   moment.
3. In each key's box under the waveform, write what that key means, and any notes ("save the really aggressive
   splash and shake for this key").
4. Fix mistakes: **Backspace** takes back the last mark; click a mark to pick it, then drag it, nudge it with `,` and
   `.`, or press **Delete**. **Ctrl+Z** undoes. Arrow keys jump back and forward; click the waveform to jump there.
5. Press **Save marks** to download `<song>.tapmarks.json`. Marks are also kept in the browser for each song, so
   closing the page loses nothing. **Load marks** opens a saved file again.

## Timing fix
Everyone taps a little late or early. With **Timing fix** on, each tap moves onto the clear hit in the music (a drum, a
sharp attack) within the snap reach (100 ms to start with), and stays where you pressed when there's no clear hit. Your
press is always kept, and you can see it: a faint tick and a line show where you actually pressed, and the small
yellow marks under the waveform are the hits it can snap to. The bar under the waveform says how late your taps
usually land. Turn **Timing fix** off and every mark is exactly where you pressed.

All the keys are listed under **Keys and help** on the page.
