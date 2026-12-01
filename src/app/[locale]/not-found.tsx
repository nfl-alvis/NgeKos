import messagesEn from "../../../messages/en.json";
import messagesId from "../../../messages/id.json";
import NotFoundContent from "@/components/NotFoundContent";

export default function NotFound() {
  return (
    <NotFoundContent
      messagesByLocale={{
        id: { notFound: messagesId.notFound },
        en: { notFound: messagesEn.notFound },
      }}
    />
  );
}
