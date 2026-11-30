let mediaRecorder;
let audioChunks = [];
let startTime;
let timerInterval;
let currentRecordingName = null;
let elapsedSeconds = 0;
let timerStartedAt = null;

// ELEMENTS

const recordButton = document.getElementById("recordButton");
const pauseButton = document.getElementById("pauseButton");
const stopButton = document.getElementById("stopButton");
const uploadButton = document.getElementById("uploadButton");
const audioFile = document.getElementById("audioFile");
const statusText = document.getElementById("statusText");
const statusIndicator = document.getElementById("statusIndicator");
const timer = document.getElementById("timer");
const audioPlayer = document.getElementById("audioPlayer");
const transcription = document.getElementById("transcriptionText");
const clearButton = document.getElementById("clearButton");
const recordingsList = document.getElementById("recordingsList");
const saveTranscriptButton = document.getElementById("saveTranscriptButton");
const saveStatus = document.getElementById("saveStatus");
const practiceLocation = document.getElementById("practiceLocation");
// Clinical report elements
const patientName = document.getElementById("patientName");
const dateOfBirth = document.getElementById("dateOfBirth");
const examinationDate = document.getElementById("examinationDate");
const generateReportButton = document.getElementById("generateReportButton");
const reportStatus = document.getElementById("reportStatus");
const API_URL = "http://127.0.0.1:8000";

// LOAD RECORDINGS
async function loadRecordings() {

    try {

        const response = await fetch(
            `${API_URL}/recordings`
        );

        if (!response.ok) {
            throw new Error(
                `Server error: ${response.status}`
            );
        }

        const recordings = await response.json();

        displayRecordings(recordings);

    } catch (error) {

        console.error("Could not load recordings:", error);

        recordingsList.innerHTML = `
            <p>
                Δεν ήταν δυνατή η φόρτωση των εγγραφών.
            </p>
        `;
    }
}

// DISPLAY RECORDINGS
function displayRecordings(recordings) {

    if (recordings.length === 0) {

        recordingsList.innerHTML = `
            <p>
                Δεν υπάρχουν αποθηκευμένες εγγραφές.
            </p>
        `;

        return;
    }

    recordingsList.innerHTML = "";

    recordings.forEach(recording => {

        const recordingElement = document.createElement("div");

        recordingElement.className = "recording-item";

        recordingElement.innerHTML = `
            <span class="recording-name">
                ${recording.name}
            </span>

            <button
                class="open-recording-button"
                data-recording="${recording.name}"
            >
                Άνοιγμα
            </button>
        `;

        recordingsList.appendChild(recordingElement);
    });

}

// OPEN RECORDING
async function openRecording(recordingName) {

    try {

        const response = await fetch(
            `${API_URL}/recordings/${recordingName}/transcript`
        );

        if (!response.ok) {
            throw new Error(
                `Server error: ${response.status}`
            );
        }

        const text = await response.text();
        transcription.value = text;
        currentRecordingName = recordingName;

        statusText.textContent =
            `Άνοιξε: ${recordingName}`;

        statusIndicator.style.background = "#22c55e";

    } catch (error) {

        console.error("Could not load transcript:", error);

        statusText.textContent =
            "Δεν ήταν δυνατή η φόρτωση της μεταγραφής.";
    }
}

function updateTimerDisplay() {
    const minutes = String(
        Math.floor(elapsedSeconds / 60)
    ).padStart(2, "0");

    const seconds = String(
        elapsedSeconds % 60
    ).padStart(2, "0");

    timer.textContent = `${minutes}:${seconds}`;
}

function startTimer() {
    // Reset the timer for a new recording.
    elapsedSeconds = 0;
    timerStartedAt = Date.now();

    clearInterval(timerInterval);

    timerInterval = setInterval(() => {
        elapsedSeconds = Math.floor(
            (Date.now() - timerStartedAt) / 1000
        );

        updateTimerDisplay();
    }, 250);

    updateTimerDisplay();
}

function pauseTimer() {
    if (timerStartedAt !== null) {
        elapsedSeconds = Math.floor(
            (Date.now() - timerStartedAt) / 1000
        );

        timerStartedAt = null;
    }

    clearInterval(timerInterval);
    timerInterval = null;

    updateTimerDisplay();
}

function resumeTimer() {
    if (timerStartedAt !== null) {
        return;
    }

    // Continue from the previously elapsed time.
    timerStartedAt = Date.now() - elapsedSeconds * 1000;

    clearInterval(timerInterval);

    timerInterval = setInterval(() => {
        elapsedSeconds = Math.floor(
            (Date.now() - timerStartedAt) / 1000
        );

        updateTimerDisplay();
    }, 250);
}

function stopTimer() {
    if (timerStartedAt !== null) {
        elapsedSeconds = Math.floor(
            (Date.now() - timerStartedAt) / 1000
        );

        timerStartedAt = null;
    }

    clearInterval(timerInterval);
    timerInterval = null;

    updateTimerDisplay();
}

recordingsList.addEventListener("click", event => {

    const button = event.target.closest(
        ".open-recording-button"
    );

    if (!button) {
        return;
    }

    const recordingName =
        button.dataset.recording;

    openRecording(recordingName);
});

// START RECORDING
recordButton.addEventListener("click", async () => {

    try {

        const stream = await navigator.mediaDevices.getUserMedia({
            audio: true
        });

        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];

        // Collect audio data while recording.
        mediaRecorder.addEventListener("dataavailable", event => {
            if (event.data.size > 0) {
            audioChunks.push(event.data);
            }
        });

        // Transcribe the recording after Stop is pressed.
        mediaRecorder.addEventListener("stop", async () => {
            console.log("Recording stopped. Starting transcription...");

            const audioBlob = new Blob(audioChunks, {
                type: mediaRecorder.mimeType || "audio/webm"
            });

            // Display the recorded audio.
            const audioUrl = URL.createObjectURL(audioBlob);
            audioPlayer.src = audioUrl;

            statusText.textContent = "Γίνεται μεταγραφή της εγγραφής...";
            statusIndicator.style.background = "#2563eb";
            transcription.value = "Transcribing...";

            try {
                const formData = new FormData();

                const recordedFile = new File(
                    [audioBlob],
                    `live_recording_${Date.now()}.webm`,
                    { type: audioBlob.type }
                );

                formData.append("file", recordedFile);

                // Send the audio to the FastAPI backend.
                const response = await fetch(`${API_URL}/transcribe`, {
                    method: "POST",
                    body: formData
                });

                if (!response.ok) {
                    const errorDetails = await response.text();

                    throw new Error(
                        `Server error ${response.status}: ${errorDetails}`
                    );
                }

                // The backend returns the transcript as plain text.
                const correctedText = await response.text();

                transcription.value = correctedText.replace(/\\n/g, "\n");

                // Refresh the saved recordings list.
                await loadRecordings();

                statusText.textContent = "Η μεταγραφή ολοκληρώθηκε.";
                statusIndicator.style.background = "#22c55e";

            } catch (error) {
                console.error("Transcription failed:", error);

                transcription.value =
                    `Error during transcription: ${error.message}`;

                statusText.textContent = "Σφάλμα κατά τη μεταγραφή.";
                statusIndicator.style.background = "#ef4444";

            } finally {
                // Release the microphone after processing.
                stream.getTracks().forEach(track => track.stop());
            }
        });

        mediaRecorder.start();

        recordButton.disabled = true;
        stopButton.disabled = false;

        pauseButton.disabled = false;
        pauseButton.hidden = false;
        pauseButton.innerHTML = "⏸ <span>Παύση</span>";

        statusText.textContent = "Εγγραφή σε εξέλιξη...";

        statusIndicator.style.background = "#ef4444";

        startTimer();

    }

    catch (error) {
        console.error("Could not start recording:",error);

        statusText.textContent =
            "Δεν ήταν δυνατή η πρόσβαση στο μικρόφωνο.";
    }

});

// PAUSE / RESUME RECORDING
pauseButton.addEventListener("click", () => {
    if (!mediaRecorder || mediaRecorder.state === "inactive") {
        return;
    }

    if (mediaRecorder.state === "recording") {
        mediaRecorder.pause();

        pauseButton.innerHTML = "▶ <span>Συνέχεια</span>";
        statusText.textContent = "Η εγγραφή έχει παύσει.";
        statusIndicator.style.background = "#f59e0b";

        pauseTimer();

    } else if (mediaRecorder.state === "paused") {
        mediaRecorder.resume();

        pauseButton.innerHTML = "⏸ <span>Παύση</span>";
        statusText.textContent = "Εγγραφή σε εξέλιξη...";
        statusIndicator.style.background = "#ef4444";

        resumeTimer();
    }
});

// STOP RECORDING
stopButton.addEventListener("click", () => {
    // Do nothing if no recording is active.
    if (!mediaRecorder || mediaRecorder.state === "inactive") {
        return;
    }

    // Stop recording. This triggers the transcription handler above.
    mediaRecorder.stop();

    mediaRecorder.stream
        .getTracks()
        .forEach(track => track.stop());

    // Reset the recording controls.
    recordButton.disabled = false;
    stopButton.disabled = true;
    pauseButton.disabled = true;
    pauseButton.hidden = true;
    pauseButton.innerHTML = "⏸ <span>Παύση</span>";

    statusText.textContent = "Η εγγραφή ολοκληρώθηκε.";

    statusIndicator.style.background = "#22c55e";

    stopTimer();

});


// OPEN FILE SELECTOR
uploadButton.addEventListener("click", () => {

    audioFile.click();

});

// CLEAR TRANSCRIPTION
clearButton.addEventListener("click", () => {

    transcription.value = "";

});

audioFile.addEventListener("change", async () => {

    const file = audioFile.files[0];

    if (!file) {
        return;
    }

    // Show the selected audio in the player
    const audioUrl = URL.createObjectURL(file);
    audioPlayer.src = audioUrl;

    // Update status
    statusText.textContent =
        `Αρχείο: ${file.name}`;

    statusIndicator.style.background = "#2563eb";

    // Show transcription status
    transcription.value = "Transcribing...";

    try {

        const formData = new FormData();

        formData.append("file", file);

        const response = await fetch(
            `${API_URL}/transcribe`,
            {
                method: "POST",
                body: formData
            }
        );

        if (!response.ok) {
            throw new Error(
                `Server error: ${response.status}`
            );
        }

        const correctedText = await response.text();

        // Convert literal "\n" sequences into actual line breaks.
        const formattedText = correctedText.replace(/\\n/g, "\n");

        transcription.value = formattedText;

        // Refresh saved recordings
        await loadRecordings();

        statusText.textContent =
            "Η μεταγραφή ολοκληρώθηκε.";

        statusIndicator.style.background = "#22c55e";

    } catch (error) {

        console.error(error);

        transcription.value =
        `Error during transcription: ${error.message}`;

        statusText.textContent =
            "Σφάλμα κατά τη μεταγραφή.";

        statusIndicator.style.background = "#ef4444";
    }
});

saveTranscriptButton.addEventListener("click", async () => {
    // Make sure a saved recording is currently open.
    if (!currentRecordingName) {
        saveStatus.textContent = "Please open a saved transcript first.";
        return;
    }

    saveTranscriptButton.disabled = true;
    saveStatus.textContent = "Saving transcript...";

    try {
        const response = await fetch(
            `${API_URL}/recordings/${currentRecordingName}/transcript`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    text: transcription.value
                })
            }
        );

        if (!response.ok) {
            const errorDetails = await response.text();
            throw new Error(
                `Server error ${response.status}: ${errorDetails}`
            );
        }

        saveStatus.textContent = "Transcript saved successfully.";
        statusText.textContent = `Saved: ${currentRecordingName}`;
        statusIndicator.style.background = "#22c55e";

    } catch (error) {
        console.error("Could not save transcript:", error);
        saveStatus.textContent = `Save failed: ${error.message}`;
        statusIndicator.style.background = "#ef4444";

    } finally {
        saveTranscriptButton.disabled = false;
    }
});

// Generate clinical report
generateReportButton.addEventListener("click", async () => {

    // Collect the information from the form.
    const reportData = {
        practice_location: practiceLocation.value,
        patient_name: patientName.value.trim(),
        date_of_birth: dateOfBirth.value,
        examination_date: examinationDate.value,
        clinical_findings: transcription.value.trim()
    };

    // Validate the required information.

    if (!reportData.practice_location) {
        reportStatus.textContent =
            "Παρακαλώ επιλέξτε οδοντιατρείο.";
    return;
    }
    
    if (!reportData.patient_name) {
        reportStatus.textContent =
            "Παρακαλώ συμπληρώστε το ονοματεπώνυμο του ασθενούς.";
        return;
    }

    if (!reportData.clinical_findings) {
        reportStatus.textContent =
            "Δεν υπάρχει κείμενο μεταγραφής για την αναφορά.";
        return;
    }

    // Prevent multiple clicks while generating the PDF.
    generateReportButton.disabled = true;
    reportStatus.textContent = "Δημιουργία PDF...";

    try {

        // Send the report data to FastAPI.
        const response = await fetch(`${API_URL}/generate-report`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(reportData)
        });

        if (!response.ok) {
            throw new Error(`Server error: ${response.status}`);
        }

        // Receive the PDF as binary data.
        const pdfBlob = await response.blob();

        // Create a temporary download link.
        const downloadUrl = URL.createObjectURL(pdfBlob);

        const link = document.createElement("a");
        link.href = downloadUrl;
        link.download = "clinical_report.pdf";

        document.body.appendChild(link);
        link.click();
        link.remove();

        // Release the temporary URL after the download starts.
        setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);

        reportStatus.textContent = "Η αναφορά δημιουργήθηκε επιτυχώς.";

    } catch (error) {

        console.error("Could not generate PDF:", error);

        reportStatus.textContent =
            `Σφάλμα κατά τη δημιουργία PDF: ${error.message}`;

    } finally {

        // Re-enable the button regardless of the outcome.
        generateReportButton.disabled = false;

    }
});

loadRecordings();