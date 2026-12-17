import {
  Body,
  Container,
  Head,
  Hr,
  Html,
  Link,
  Preview,
  Tailwind,
  Text,
} from "@react-email/components";
import * as React from "react";

void React;

export interface ResetConfirmationEmailProps {
  supportUrl?: string;
}

export const ResetConfirmationEmail = ({ supportUrl }: ResetConfirmationEmailProps = {}) => (
  <Html>
    <Head />
    <Preview>Your TicketFlow password has been changed</Preview>
    <Tailwind>
      <Body className="bg-gray-100 font-sans">
        <Container className="mx-auto my-10 max-w-[465px] rounded border border-solid border-gray-200 bg-white p-8">
          <Text className="mb-2 text-center text-sm font-bold tracking-wider text-[#5F51E8] uppercase">
            TicketFlow
          </Text>
          <Text className="text-xl font-bold text-green-600">Password Updated</Text>
          <Text className="text-sm leading-6 text-gray-800">
            Your password for <strong>TicketFlow</strong> was successfully changed.
          </Text>
          <Text className="text-sm leading-6 text-gray-800">
            If you did not make this change, please{" "}
            {supportUrl ? (
              <Link href={supportUrl} className="text-[#5F51E8] underline">
                contact our security team
              </Link>
            ) : (
              "contact our security team"
            )}{" "}
            immediately to secure your account.
          </Text>
          <Text className="mt-6 text-sm text-gray-500">
            For your security, you have been logged out of all other devices.
          </Text>
          <Hr className="my-6 border-gray-200" />
          <Text className="text-center text-xs text-gray-400">TicketFlow</Text>
        </Container>
      </Body>
    </Tailwind>
  </Html>
);

export default ResetConfirmationEmail;
