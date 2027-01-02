import api from "../../api/axios";

// The PDF tools are big, so they only load when someone needs them.
export async function downloadTranscript(studentId) {
  const [{ data }, { createTranscript }] = await Promise.all([
    api.get(`/students/${studentId}/transcript/`),
    import("./transcriptPdf"),
  ]);
  const { pdf, fileName } = await createTranscript(data);
  pdf.save(fileName);
}
