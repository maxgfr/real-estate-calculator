import { useRef } from "react";
import { Box, Tooltip, useColorModeValue, useDisclosure, useOutsideClick, VisuallyHidden } from "@chakra-ui/react";
import { InfoOutlineIcon } from "@chakra-ui/icons";

/** The explanation behind a label. A tooltip alone never opens on a phone, which has no hover. */
export default function Help({ about, text }: { about: string; text: string }) {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const ref = useRef<HTMLButtonElement>(null);
  const color = useColorModeValue("gray.500", "gray.400");
  useOutsideClick({ ref, handler: onClose, enabled: isOpen });
  return (
    <Tooltip
      label={text}
      isOpen={isOpen}
      onOpen={onOpen}
      onClose={onClose}
      closeOnClick={false}
      closeOnPointerDown={false}
      fontSize="xs"
      placement="top"
      hasArrow
      maxW="280px"
    >
      <Box
        as="button"
        type="button"
        ref={ref}
        onClick={onOpen}
        cursor="help"
        color={color}
        display="inline-flex"
        alignItems="center"
        justifyContent="center"
        // 24px to touch, 10px to look at
        boxSize="24px"
        my="-6px"
        ml="-6px !important"
        flexShrink={0}
      >
        <VisuallyHidden>{`About ${about}`}</VisuallyHidden>
        <InfoOutlineIcon boxSize="10px" aria-hidden />
      </Box>
    </Tooltip>
  );
}
