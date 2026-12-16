//This folder contains the model files exported from Teachable Machine. 
const modelFolder = "./model/";

// Group the six labels from metadata.json into three actions.
const poseLabels = {
  colder: "colder",
  colder1: "colder",
  warmer: "warmer",
  warmer1: "warmer",
  same: "same",
  same1: "same",
};
// The weather data is loaded from a CSV file in the data folder.
let weatherData = [];
let visibleDays = [];

let colderCheckbox;
let warmerCheckbox;
let cameraButton;
let cameraPreview;
let poseStatus;

let poseModel;
let webcam;
let pendingPose = "";
let stableFrames = 0;
let lastPose = "";

async function setup() {
  let canvas = createCanvas(1100, 650);
  canvas.parent("main");
  textFont("Arial");
  // Connect the sketch to the controls in index.html.
  colderCheckbox = document.getElementById("colder");
  warmerCheckbox = document.getElementById("warmer");
  cameraButton = document.getElementById("camera-button");
  cameraPreview = document.getElementById("camera-preview");
  poseStatus = document.getElementById("pose-status");

  colderCheckbox.addEventListener("change", filterDays);
  warmerCheckbox.addEventListener("change", filterDays);
  document.getElementById("show-all").addEventListener("click", showAll);
  cameraButton.addEventListener("click", toggleCamera);

  try {
    // Load the CSV file with weather data. 
    let table = await loadTable(
      "data/weather_october_2026.csv",
      ",",
      "header"
    );

    for (let row = 0; row < table.getRowCount(); row++) {
      let day = {
        date: table.getString(row, "date"),
        actual: table.getNum(row, "actual_temp_c"),
        feels: table.getNum(row, "feels_like_c"),
        wind: table.getNum(row, "max_wind_kmh"),
        rain: table.getNum(row, "precipitation_mm"),
        humidity: table.getNum(row, "humidity_percent"),
      };

      if (day.date && Number.isFinite(day.actual) && Number.isFinite(day.feels)) {
        weatherData.push(day);
      }
    }

    if (weatherData.length === 0) {
      showDataStatus("No weather rows found. Check the CSV column names.");
    }

    filterDays();
  } catch (error) {
    console.error("CSV loading failed:", error);
    showDataStatus("Could not load data/weather_october_2026.csv.");
  }
}

function showDataStatus(message) {
  let status = document.getElementById("status");
  status.textContent = message;
  status.hidden = false;
}
// Filter the weather data based on the checkboxes. If both are unchecked, show all days.
function filterDays() {
  let showColder = colderCheckbox.checked;
  let showWarmer = warmerCheckbox.checked;
  visibleDays = [];

  for (let day of weatherData) {
    let gap = day.feels - day.actual;

    if (
      (!showColder && !showWarmer) ||
      (showColder && gap < 0) ||
      (showWarmer && gap > 0)
    ) {
      visibleDays.push(day);
    }
  }
}

function showAll() {
  colderCheckbox.checked = false;
  warmerCheckbox.checked = false;
  filterDays();
}

async function toggleCamera() {
  if (webcam) {
    stopCamera();
    return;
  }

  cameraButton.disabled = true;
  poseStatus.textContent = "Loading the pose model…";

  let nextCamera;

  try {
    if (!poseModel) {
      poseModel = await tmPose.load(
        modelFolder + "model.json",
        modelFolder + "metadata.json"
      );
    }

    poseStatus.textContent = "Waiting for camera permission…";

    nextCamera = new tmPose.Webcam(240, 240, true);
    await nextCamera.setup();
    await nextCamera.play();

    webcam = nextCamera;
    cameraPreview.replaceChildren(webcam.canvas);
    cameraPreview.hidden = false;

    cameraButton.textContent = "Stop Camera";
    poseStatus.textContent = "Step back until both arms fit.";

    readPose(webcam);
  } catch (error) {
    console.error("Could not start pose controls:", error);

    if (nextCamera?.webcam?.srcObject) {
      nextCamera.stop();
    }

    poseStatus.textContent =
      "Camera unavailable. Check permissions and the model folder.";
  } finally {
    cameraButton.disabled = false;
  }
}

function stopCamera() {
  if (webcam) {
    webcam.stop();
  }

  webcam = null;
  cameraPreview.replaceChildren();
  cameraPreview.hidden = true;

  cameraButton.textContent = "Start Camera";
  poseStatus.textContent = "Camera off";

  pendingPose = "";
  stableFrames = 0;
  lastPose = "";
}

async function readPose(currentCamera) {
  if (webcam !== currentCamera) {
    return;
  }

  try {
    currentCamera.update();

    let { pose, posenetOutput } = await poseModel.estimatePose(
      currentCamera.canvas
    );

    if (webcam !== currentCamera) {
      return;
    }

    let detected = "";

    // Check that both shoulders and wrists are visible before reacting.
    if (
      pose &&
      pose.keypoints.filter(function (point) {
        return (
          ["leftShoulder", "rightShoulder", "leftWrist", "rightWrist"]
            .includes(point.part) &&
          point.score >= 0.35
        );
      }).length === 4
    ) {
      let prediction = await poseModel.predict(posenetOutput);

      if (webcam !== currentCamera) {
        return;
      }

      let scores = { colder: 0, warmer: 0, same: 0 };

      for (let result of prediction) {
        let group = poseLabels[result.className];

        if (group) {
          scores[group] += result.probability;
        }
      }
      // Accept a pose only when its combined confidence reaches 75%.
      for (let group of Object.keys(scores)) {
        if (scores[group] >= 0.75) {
          detected = group;
        }
      }
    }

    updatePose(detected);
    // Schedule the next prediction after the current one finishes.
    requestAnimationFrame(function () {
      readPose(currentCamera);
    });
  } catch (error) {
    if (webcam !== currentCamera) {
      return;
    }

    console.error("Pose prediction failed:", error);
    stopCamera();
    poseStatus.textContent =
      "Pose detection stopped. You can still use the filters.";
  }
}

function updatePose(detected) {
  // Wait for three matching predictions before switching filters.
  if (detected === pendingPose) {
    stableFrames++;
  } else {
    pendingPose = detected;
    stableFrames = 1;
  }

  if (stableFrames !== 3 || detected === lastPose) {
    return;
  }

  lastPose = detected;
//Cold and warm update the same checkboxes as the mouse. Neutral keeps the filter.
  if (detected === "colder" || detected === "warmer") {
    colderCheckbox.checked = detected === "colder";
    warmerCheckbox.checked = detected === "warmer";
    filterDays();

    poseStatus.textContent =
      detected === "colder" ? "Pose: colder" : "Pose: warmer";
  } else {
    poseStatus.textContent =
      detected === "same" ? "Pose: neutral" : "Waiting for a clear pose";
  }
}
// Draw the weather first so the chart, title, and labels sit above it.
function draw() {
  background(16, 21, 34);

  let activeDay = getActiveDay();

  drawWeatherEffects(activeDay);
  drawTitle();
  drawLegend();
  drawWeatherPortrait(activeDay);
  drawSelectedDayInformation(activeDay);
}

function drawTitle() {
  noStroke();
  fill(255);
  textAlign(LEFT, TOP);
  textSize(30);
  text("The Weather Feels Different", 55, 35);

  fill(180, 190, 205);
  textSize(15);
  text("Brooklyn, New York · October 2026", 58, 78);
  text("Measured temperature compared with perceived temperature", 58, 100);
}

function drawLegend() {
  noStroke();

  fill(110, 190, 245);
  circle(760, 55, 18);

  fill(247, 157, 102);
  circle(940, 55, 18);

  fill(235);
  textAlign(LEFT, TOP);
  textSize(14);
  text("Actual Temperature", 775, 48);
  text("Feels-Like Temperature", 955, 48);

  fill(155, 165, 185);
  textSize(12);
  text("Move your mouse over a day to compare", 760, 82);
  text("the actual and feels-like temperatures.", 760, 101);
}

// Convert the mouse position to an index in the filtered timeline.
function getActiveDay() {
  if (visibleDays.length === 0 || mouseY < 270 || mouseY > 414) {
    return null;
  }

  let spacing = (width - 150) / visibleDays.length;
  let index = floor((mouseX - 75) / spacing);

  return visibleDays[index] || null;
}

function drawWeatherPortrait(activeDay) {
  if (visibleDays.length === 0) {
    if (weatherData.length > 0) {
      fill(180, 190, 205);
      textAlign(LEFT, TOP);
      textSize(16);
      text("No dates match these filters.", 75, 335);
    }
    return;
  }

  let y = 335;
  let spacing = (width - 150) / visibleDays.length;

  noStroke();
  fill(175, 185, 200);
  textAlign(LEFT, TOP);
  textSize(14);
  text(visibleDays.length + " of " + weatherData.length + " days shown", 75, 210);

  stroke(65, 75, 95);
  strokeWeight(1);
  line(75, y, width - 75, y);

  for (let i = 0; i < visibleDays.length; i++) {
    let day = visibleDays[i];
    let x = 75 + i * spacing + spacing / 2;
    let gap = day.feels - day.actual;
    // The gap sets the distance between the circles. Each temperature sets a radius.
    let gapDistance = map(abs(gap), 0, 12, 8, 55, true);

    // Move both circles together so the gap still shows the temperature difference.
    let windOffset = 0;

    if (day === activeDay && day.wind > 0) {
      let movement = map(day.wind, 0, 60, 0, 9, true);
      windOffset = sin(frameCount * 0.08) * movement;
    }

    let actualX = x - gapDistance / 2 + windOffset;
    let feelsX = x + gapDistance / 2 + windOffset;
    let actualRadius = map(day.actual, 5, 26, 12, 34, true);
    let feelsRadius = map(day.feels, 5, 26, 12, 34, true);

    if (gap < 0) {
      stroke(91, 153, 205);
    } else if (gap > 0) {
      stroke(231, 143, 98);
    } else {
      stroke(145, 154, 176);
    }

    strokeWeight(1.5);
    line(actualX, y, feelsX, y);

    if (day === activeDay) {
      noFill();
      stroke(255, 235, 150);
      strokeWeight(2);
      rect(x - spacing / 2, y - 43, spacing, 86, 5);
    }

    noStroke();

    fill(110, 190, 245, 220);
    circle(actualX, y, actualRadius * 2);

    fill(247, 157, 102, 220);
    circle(feelsX, y, feelsRadius * 2);

    fill(100, 110, 130);
    rect(x - 1, y + 48, 2, 7);

    if (spacing >= 55 || i % 5 === 0 || i === visibleDays.length - 1) {
      fill(175, 185, 200);
      textAlign(CENTER, TOP);
      textSize(11);
      text(day.date.substring(5), x, y + 62);
    }
  }

  noStroke();
  fill(170, 180, 200);
  textAlign(LEFT, TOP);
  textSize(13);
  text("Distance between circles = temperature difference", 75, 440);
  text("Blue connection: feels colder · Orange connection: feels warmer", 75, 461);
}
// Show details for the date under the mouse, or a hint when no date is selected.
function drawSelectedDayInformation(day) {
  noStroke();
  fill(28, 35, 53);
  rect(75, 515, 950, 92, 14);
  textAlign(LEFT, TOP);

  if (!day) {
    fill(190, 200, 215);
    textSize(15);
    text(
      "Hover over a date to see its temperatures, wind, rain and humidity.",
      95,
      552
    );
    return;
  }

  let gap = day.feels - day.actual;
  let feelingMessage = "Feels the same";

  if (gap < 0) {
    feelingMessage = "Feels colder";
  } else if (gap > 0) {
    feelingMessage = "Feels warmer";
  }

  fill(245);
  textSize(18);
  text(day.date, 95, 535);

  fill(190, 200, 215);
  textSize(14);
  text("Actual: " + day.actual.toFixed(1) + "°C", 250, 538);
  text("Feels like: " + day.feels.toFixed(1) + "°C", 410, 538);
  text("Difference: " + gap.toFixed(1) + "°C", 595, 538);

  text("Humidity: " + weatherValue(day.humidity, 0, "%"), 250, 570);
  text("Max wind: " + weatherValue(day.wind, 1, " km/h"), 410, 570);
  text("Rain: " + weatherValue(day.rain, 1, " mm"), 595, 570);

  fill(245, 190, 130);
  text(feelingMessage, 800, 536);

}

function weatherValue(value, digits, unit) {
  return Number.isFinite(value) ? value.toFixed(digits) + unit : "—";
}

function drawWeatherEffects(day) {
  if (!day) {
    return;
  }

  let wind = day.wind > 0 ? constrain(day.wind, 0, 60) : 0;
  let rain = day.rain > 0 ? constrain(day.rain, 0, 25) : 0;

  push();
  strokeWeight(1.2);
// Wind effect: the number of lines is based on the wind value, and their speed is also based on the wind value.
  if (wind > 0) {
    let windCount = floor(map(wind, 0, 60, 6, 24));
    let windSpeed = map(wind, 0, 60, 0.4, 4);
    let lineLength = map(wind, 0, 60, 24, 90);

    stroke(155, 205, 255, map(wind, 0, 60, 38, 92));

    for (let i = 0; i < windCount; i++) {
      let x = (i * 139 + frameCount * windSpeed) % (width + lineLength);
      x -= lineLength;
      let y = 140 + (i * 67) % 340;

      line(x, y, x + lineLength, y);
    }
  }
// Rainfall effect: the number of raindrops is based on the rain value, and their slant is based on the wind value.
  if (rain > 0) {
  let rainCount = floor(map(rain, 0, 25, 24, 125));
  let slant = map(wind, 0, 60, 0, 7);

  stroke(135, 190, 255, 105);

  // Use rainCount and calculate each drop position from frameCount.

  for (let i = 0; i < rainCount; i++) {
    let x = (i * 73 + 29) % width;
    let fallSpeed = 3 + i % 3;
    let y = 135 + (i * 47 + frameCount * fallSpeed) % 340;
    let dropLength = 8 + i % 7;

    line(x, y, x + slant, y + dropLength);
  }
}

  pop();
}
