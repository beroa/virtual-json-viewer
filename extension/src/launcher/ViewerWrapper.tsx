import { App as ViewerApp } from "@/viewer/App";
import { fetchXmlText } from "@/viewer/commons/DocumentText";
import { JSX, useState } from "react";

export function ViewerWrapper(): JSX.Element {
  const [sourceText, setSourceText] = useState("");

  if (!sourceText) {
    return (
      <div className="grid h-screen grid-cols-1 place-items-center">
        <DocumentPicker onFileRead={setSourceText} />
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col">
      <ViewerApp sourceText={sourceText} />
    </div>
  );
}

type DocumentPickerProps = {
  onFileRead: (content: string) => void;
};

function DocumentPicker({ onFileRead }: DocumentPickerProps): JSX.Element {
  const onChange: React.ChangeEventHandler<HTMLInputElement> = async (
    event,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      onFileRead(await readDocumentFile(file));
    } catch (error) {
      alert(`Error reading file: ${error}`);
    }
  };

  return (
    <form>
      <input
        type="file"
        accept=".json,.jsonl,.xml,.rss,.atom,.svg,.xhtml"
        multiple={false}
        onChange={onChange}
      />
    </form>
  );
}

async function readDocumentFile(file: File): Promise<string> {
  if (!/\.(?:xml|rss|atom|svg|xhtml)$/i.test(file.name)) return file.text();

  const url = new URL(URL.createObjectURL(file));
  try {
    return await fetchXmlText(url);
  } finally {
    URL.revokeObjectURL(url.href);
  }
}
