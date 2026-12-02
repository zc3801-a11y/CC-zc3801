let weatherTable;
let weatherData = [];

let selectedDay = -1;
let automaticDay = 0;

async function setup() {
  let canvas = createCanvas(1100, 650);
  canvas.parent("main");
  textFont("Arial");

  try {
    weatherTable = await loadTable(
      "data/weather_october_2026.csv",
      ",",
      "header"
    );

  for (let row = 0; row < weatherTable.getRowCount(); row++) {
    let weatherDay = {
      date: weatherTable.getString(row, "date"),
      actual: weatherTable.getNum(row, "actual_temp_c"),
      feels: weatherTable.getNum(row, "feels_like_c"),
      wind: weatherTable.getNum(row, "max_wind_kmh"),
      rain: weatherTable.getNum(row, "precipitation_mm"),
      humidity: weatherTable.getNum(row, "humidity_percent"),
    };
    weatherData.push(weatherDay);
  }
} catch (error) {
  console.error("CSV loading failed:", error);
  document.getElementById("status").innerHTML = "CSV loading failed. Check the data folder and file name.";
}
}

function draw() {
  background(16, 21, 34);

  drawTitle();
  drawLegend();
  drawWeatherPortrait();
  drawSelectedDayInformation();
}

function drawTitle() {
  fill(255);
  noStroke();

  textAlign(LEFT, TOP);
  textSize(30);
  text("The Weather Feels Different", 55, 35);

  fill(180, 190, 205);
  textSize(15);
  text("New York City, October 2026", 58, 78);

  text("Measured temperature compared with perceived temperature", 58, 100);
}

function drawLegend() {
  noStroke();

  //actual temperature legend
  fill(110, 190, 245);
  circle(760, 55, 18);

  fill(235);
  textAlign(LEFT, TOP);
  textSize(14);
  text("Actual Temperature", 775, 48);

  //feels-like temperature legend
  fill(247, 157, 102);
  circle(940, 55, 18);

  fill(235);
  text("Feels-Like Temperature", 955, 48);

  fill(145, 155, 175);
  textAlign(LEFT, TOP);
  textSize(12);
  text("Move your mouse over a day to compare", 760, 82);
  text("the actual and feels-like temperatures.", 760, 101);
}

function drawWeatherPortrait() {
  if (weatherData.length === 0) {
    return;
  }

  let left = 75;
  let right = width - 75;
  let y = 335;
  let spacing = (right - left) / (weatherData.length);

  stroke(65, 75, 95);
  strokeWeight(1);
  line(left, y, right, y);

  for (let i = 0; i < weatherData.length; i++) {
    let day = weatherData[i];

    let x = left + i * spacing + spacing / 2;

    // Draw difference of actual temperature and feels-like temperature 
    let gap = day.feels - day.actual;
    //A larger difference creates a larger distance between circles
    let gapDistance = map(abs(gap), 0, 12, 8, 55, true);

    let actualX = x - gapDistance / 2;
    let feelsX = x + gapDistance / 2;

    //Temperature controls the size of each circle
    let actualRadius = map(day.actual, 5, 26, 12, 34, true);
    
    let feelsRadius = map(day.feels, 5, 26, 12, 34, true);

    // Highlight the active day
    if (i === getActiveDay()) {
      stroke(255, 235, 150);
      strokeWeight(3);
    } else if (gap < 0) {
      //blue means it feels colder
      stroke(91, 153, 205);
      strokeWeight(1.5);
    } else {
      //orange means it feels warmer
      stroke(231, 143, 98);
      strokeWeight(1.5);
    }

    //Connection between actual and feels-like temperature
    line(actualX, y, feelsX, y);
    
    // Draw actual temperature circle
    noStroke();
    fill(110, 190, 245, 220);
    circle(actualX, y, actualRadius * 2);

    // Draw feels-like temperature circle
    fill(247, 157, 102, 220);
    circle(feelsX, y, feelsRadius * 2);

    //small mark for each date
    fill(100, 110, 130);
    rect(x - 1, y + 48, 2, 7);

    //selected dates below the data
    if (i % 5 === 0 || i === weatherData.length - 1) {
      fill(175, 185, 200);
      textAlign(CENTER, TOP);
      textSize(11);
      text(day.date.substring(5), x, y + 62);
    }
  }

  fill(150, 160, 180);
  textAlign(LEFT, TOP);
  textSize(13);

  text("distance between circles = difference in temperature", 75, y + 105);
  text("blue connection: feels colder · orange connection: feels warmer", 75, y + 126);
}

function getActiveDay() {
  if (selectedDay >= 0) {
    return selectedDay;
  } 
 
    return automaticDay;
  }

  function drawSelectedDayInformation() {
    if (weatherData.length === 0) {
      return;
    }

    let index = getActiveDay();
    let day = weatherData[index];

    let gap = day.feels - day.actual;
    let feelingMessage = "feels about the same";

    if (gap < -0.5) {
      feelingMessage = "feels colder than the measured temperature";
    } else if (gap > 0.5) {
      feelingMessage = "feels warmer than the measured temperature";
    }

    fill(28, 35, 53);
    noStroke(); 
    rect(75, 515, width - 100, 92, 14);

    fill(245);
    textAlign(LEFT, TOP);
    textSize(18);
    text(day.date, 95, 535);

    textSize(14);
    fill(190, 200, 215);

    text("Actual: " + day.actual.toFixed(1) + "°C", 250, 538);
    text("Feels like: " + day.feels.toFixed(1) + "°C", 410, 538);
    text("Difference: " + gap.toFixed(1) + "°C", 595, 538);

    fill(175, 185, 220);
    text("Max wind: " + day.wind.toFixed(1) + " km/h", 410, 570);
    text("Rain: " + day.rain.toFixed(1) + " mm", 595, 570);
    text("Humidity: " + day.humidity.toFixed(0) + "%", 250, 570);

    fill(245, 190, 130);
    text(feelingMessage, 760, 553);
  }

  function mouseMoved() {
    if (weatherData.length === 0) {
      return;
    }

    let left = 75;
    let right = width - 75;
    let spacing = (right - left) / (weatherData.length);

    let hovered = floor((mouseX - left) / spacing);
    if (hovered >= 0 && hovered < weatherData.length && mouseY > 155 && mouseY < 470) {
      selectedDay = hovered;
    } else {
      selectedDay = -1;
    }
  }
