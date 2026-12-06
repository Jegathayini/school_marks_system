/*
 * School Academic Management System V2
 * GitHub Pages — Fictional Demo Data
 *
 * All student names, IDs, logos, and marks are fictional.
 * No connection to Google Sheets or real school records.
 */

(function () {
  "use strict";

  const GRADES = Array.from(
    { length: 13 },
    (_, index) => index + 1
  );

  const TERMS = [
    "Term 1",
    "Term 2",
    "Term 3"
  ];

  const SUBJECTS = [
    "Maths",
    "Science",
    "Tamil",
    "English"
  ];

  const FIRST_NAMES = [
    "Aarav",
    "Anika",
    "Kavin",
    "Nila",
    "Tharun",
    "Meera",
    "Arjun",
    "Ishani",
    "Yuvan",
    "Kavya",
    "Rithik",
    "Diya"
  ];

  const LAST_NAMES = [
    "Kumar",
    "Rajan",
    "Selvan",
    "Nathan",
    "Devan",
    "Mohan",
    "Ravi",
    "Arul",
    "Mani",
    "Siva",
    "Vimal",
    "Kannan"
  ];

  const STUDENTS_PER_GRADE = 12;

  // Deterministic marks: identical initial data on every device.
  function generateMark(
    grade,
    studentIndex,
    termIndex,
    subjectIndex
  ) {
    const seed =
      grade * 17 +
      studentIndex * 11 +
      termIndex * 7 +
      subjectIndex * 13;

    return 35 + (seed % 66);
  }

  function generateSBAMark(
    grade,
    studentIndex,
    termIndex,
    subjectIndex
  ) {
    const seed =
      grade * 13 +
      studentIndex * 9 +
      termIndex * 11 +
      subjectIndex * 7;

    return 45 + (seed % 56);
  }

  function generateStudent(grade, studentIndex) {
    const firstName =
      FIRST_NAMES[(studentIndex + grade - 1) % FIRST_NAMES.length];

    const lastName =
      LAST_NAMES[(studentIndex * 3 + grade - 1) % LAST_NAMES.length];

    const id =
      "DEMO-" +
      String(grade).padStart(2, "0") +
      "-" +
      String(studentIndex + 1).padStart(3, "0");

    const marks = {};
    const sba = {};

    TERMS.forEach((term, termIndex) => {
      marks[term] = {};
      sba[term] = {};

      SUBJECTS.forEach((subject, subjectIndex) => {
        // A few absent students to demonstrate ABSENT = 0.
        const absent =
          (grade + studentIndex + termIndex + subjectIndex) % 37 === 0;

        // A few pending marks to demonstrate incomplete reports.
        const pending =
          (grade * 3 + studentIndex + termIndex + subjectIndex) % 41 === 0;

        if (!pending) {
          marks[term][subject] = absent
            ? "ABSENT"
            : generateMark(
                grade,
                studentIndex,
                termIndex,
                subjectIndex
              );
        }

        // SBA records are maintained independently of exam marks.
        const sbaPending =
          (grade + studentIndex * 2 + termIndex + subjectIndex) % 43 === 0;

        if (!sbaPending) {
          sba[term][subject] = generateSBAMark(
            grade,
            studentIndex,
            termIndex,
            subjectIndex
          );
        }
      });
    });

    return {
      id,
      name: firstName + " " + lastName,
      grade,
      marks,
      sba
    };
  }

  // Generate a compact fictional school crest PNG data URL using Canvas (browser only).
  window.createDemoSampleLogoDataUrl = function createDemoSampleLogoDataUrl() {
    try {
      if (typeof document === "undefined") return "";
      const canvas = document.createElement("canvas");
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext("2d");
      if (!ctx) return "";

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 128, 128);

      // Shield crest
      ctx.fillStyle = "#122b55";
      ctx.beginPath();
      ctx.moveTo(20, 18);
      ctx.lineTo(108, 18);
      ctx.lineTo(108, 70);
      ctx.quadraticCurveTo(108, 102, 64, 116);
      ctx.quadraticCurveTo(20, 102, 20, 70);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#93c5fd";
      ctx.lineWidth = 4;
      ctx.stroke();

      // Open book / emblem accent
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(40, 44, 21, 28);
      ctx.fillRect(67, 44, 21, 28);
      ctx.fillStyle = "#3b82f6";
      ctx.fillRect(62, 44, 4, 28);

      ctx.fillStyle = "#e2e8f0";
      ctx.font = "bold 14px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("DEMO", 64, 96);

      return canvas.toDataURL("image/png");
    } catch (_err) {
      return "";
    }
  };

  const students = [];

  GRADES.forEach(grade => {
    for (let index = 0; index < STUDENTS_PER_GRADE; index++) {
      students.push(generateStudent(grade, index));
    }
  });

  window.DEMO_INITIAL_DATA = {
    version: 4,
    academicYear: 2026,
    schoolName: "Demo School (Fictional)",
    logoDataUrl: "",
    demoSetupCompleted: true,
    demoAdminAlias: null,
    grades: GRADES.map(
      grade => "Grade " + String(grade).padStart(2, "0")
    ),
    terms: TERMS,
    subjects: SUBJECTS,
    teacherAssignments: {
      demo_teacher: {
        grades: ["Grade 06", "Grade 07", "Grade 10", "Grade 12"],
        subjects: ["Maths", "Science"]
      }
    },
    marksAudit: [],
    students
  };

  console.info(
    "School Academic V2 fictional demo initialized:",
    students.length,
    "students across",
    GRADES.length,
    "grades."
  );
})();