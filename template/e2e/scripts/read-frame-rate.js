// Runs inside Maestro, see ../subflows/measure-stop.yaml. The monitor reads
// "UI 60 · avg 60 · low 58. JS 60 · avg 60 · low 60", and only its numbers are the same in every language.
var numbers = maestro.copiedText.match(/\d+/g).map(Number);
var uiAverage = numbers[1];
var uiLowest = numbers[2];
var jsAverage = numbers[4];
var jsLowest = numbers[5];

output.lowestFrameRate = Math.min(output.lowestFrameRate || uiLowest, uiLowest, jsLowest);
console.log(
  ACTION + ': ' + show('UI', uiAverage, uiLowest) + ', ' + show('JS', jsAverage, jsLowest),
);

function show(thread, average, lowest) {
  return thread + ' ' + average + ' (lowest ' + lowest + ')';
}
