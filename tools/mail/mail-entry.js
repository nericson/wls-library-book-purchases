import PostalMime from "postal-mime";
import MsgModule from "@kenjiuno/msgreader";
export async function readMail(file) {
  const buffer = await file.arrayBuffer();
  if (/\.msg$/i.test(file.name)) {
    const Reader = MsgModule.default || MsgModule;
    const item = new Reader(buffer).getFileData();
    return {
      text: item.body,
      html: item.bodyHtml || (item.html && new TextDecoder().decode(item.html)),
      subject: item.subject,
    };
  }
  return new PostalMime().parse(buffer);
}
